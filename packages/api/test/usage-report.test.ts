/**
 * The usage report follows an install over time, so it rests on two promises
 * (sites/docs/operations.mdx): nothing leaves before the owner's yes, and it
 * says what the docs list and no more. A no has to undo it, whatever fails on
 * the way.
 */
import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pkg from "../../../package.json";

spyOn(console, "log").mockImplementation(() => {});

const DAY = new Date("2027-01-01T09:00:00Z");
const LATER = new Date("2027-01-01T23:59:00Z");
const NEXT_DAY = new Date("2027-01-02T00:30:00Z");
const SETTINGS = {
	ORIGIN: "https://my-private-server.test",
	TILLIA_ADMIN_EMAIL: "owner@example.com",
	TILLIA_ADMIN_PASSWORD: "a-long-owner-password",
	ENCRYPTION_KEY:
		"3f9a1c0e7b2d4f6a8c1e3b5d7f9a2c4e6b8d0f1a3c5e7b9d2f4a6c8e0b1d3f5a",
};

type Sent = { method: string; path: string; body: { id: string } };

let dir: string;
let file: string;
let url: string;
let server: ReturnType<typeof Bun.serve>;
let sent: (Sent & { headers: Record<string, string> })[];
let respond: () => Response | Promise<Response>;
let usage: typeof import("../src/lib/usage-report.ts");
let db: typeof import("../src/db").db;
let schema: typeof import("../src/db/schema.ts");

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "tillia-usage-test-"));
	Object.assign(Bun.env, SETTINGS, { DB_FILE_NAME: join(dir, "sqlite.db") });
	usage = await import("../src/lib/usage-report.ts");
	({ db } = await import("../src/db"));
	schema = await import("../src/db/schema.ts");
	server = Bun.serve({
		port: 0,
		fetch: async (request) => {
			const { pathname, search } = new URL(request.url);
			sent.push({
				method: request.method,
				path: pathname + search,
				headers: Object.fromEntries(request.headers),
				body: (await request.json()) as Sent["body"],
			});
			return respond();
		},
	});
	url = new URL("/api/usage", server.url).href;
});

beforeEach(() => {
	sent = [];
	respond = () => new Response(null, { status: 204 });
	file = join(dir, `${crypto.randomUUID()}.json`);
});

afterAll(async () => {
	await server.stop(true);
	await rm(dir, { recursive: true, force: true });
});

const turn = (now: Date) => usage.exchangeUsage({ file, url, now });
const methods = () => sent.map((s) => s.method);

test("nothing is sent, and no ID exists, until the owner says yes", async () => {
	expect(usage.usageChoice(file)).toBeNull();
	await turn(DAY);
	usage.chooseUsage(false, file);
	expect(usage.usageChoice(file)).toBe(false);
	await turn(DAY);
	expect(sent).toEqual([]);
	expect(await Bun.file(file).json()).toMatchObject({ id: null, forget: [] });
});

test("the report is the one in the docs, and a full install shows nothing more", async () => {
	const docs = await Bun.file(
		join(import.meta.dir, "../../../sites/docs/operations.mdx"),
	).text();
	const promised = JSON.parse(docs.match(/```json\n([\s\S]*?)```/)?.[1] ?? "");
	expect(await usage.usageReport()).toMatchObject({
		members: "1",
		features: { documents: false, mcp: false, syncAlerts: false },
		integrations: [],
	});

	const person = { password: "", apiKeyHash: "" };
	const [ada, grace] = await db
		.insert(schema.users)
		.values([
			{ ...person, name: "Ada", email: "ada@x.test", ntfyTopic: "ada-topic" },
			{ ...person, name: "Grace", email: "grace@x.test" },
		])
		.returning();
	if (!ada || !grace) throw new Error("no members");
	await db.insert(schema.integrations).values([
		{ vendor: "withings", userId: ada.id },
		{ vendor: "garmin", userId: ada.id, garminEmail: "ada@garmin.test" },
		{ vendor: "garmin", userId: grace.id },
		// What someone typed in by hand is no integration.
		{ vendor: "manual", userId: grace.id },
	]);
	// In no field of the report, as it would say something about Ada's health.
	await db
		.insert(schema.cycleDays)
		.values({ userId: ada.id, date: "2026-12-30", flow: "light" });

	usage.chooseUsage(true, file);
	await turn(DAY);
	expect(sent).toHaveLength(1);
	const { body, headers, method, path } = sent[0] as (typeof sent)[number];
	expect([method, path]).toEqual(["POST", "/api/usage"]);
	expect(body).toEqual({
		id: expect.stringMatching(/^[0-9a-f]{64}$/),
		version: pkg.version,
		cpu: process.arch,
		members: "2-5",
		features: {
			documents: false,
			mcp: false,
			syncAlerts: true,
			newDesign: false,
		},
		integrations: ["garmin", "withings"],
	} as unknown as Sent["body"]);
	// Same fields as the docs, nested ones included.
	const shape = (v: unknown): unknown =>
		v && typeof v === "object" && !Array.isArray(v)
			? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]))
			: typeof v;
	expect(shape(body)).toEqual(shape(promised));
	// Every header, so one added later has to be added here too.
	expect(headers).toEqual({
		accept: "*/*",
		"accept-encoding": expect.any(String),
		connection: "keep-alive",
		"content-length": expect.any(String),
		"content-type": "application/json",
		host: server.url.host,
		"user-agent": "tillia",
	});
});

test("one report a day under one ID, and a failed one is sent again", async () => {
	usage.chooseUsage(true, file);
	respond = () => new Response("down", { status: 503 });
	await turn(DAY);
	respond = () => new Response(null, { status: 204 });
	await turn(DAY);
	await turn(LATER);
	expect(sent).toHaveLength(2);
	await turn(NEXT_DAY);
	expect(sent).toHaveLength(3);
	expect(new Set(sent.map((s) => s.body.id)).size).toBe(1);
	// tillia.dev never learns the ID this server keeps, only its hash.
	const { id } = await Bun.file(file).json();
	expect(JSON.stringify(sent)).not.toContain(id);
});

test("a no deletes what was sent, however long tillia.dev is away", async () => {
	usage.chooseUsage(true, file);
	await turn(DAY);
	usage.chooseUsage(false, file);
	respond = () => new Response("down", { status: 503 });
	await turn(DAY);
	// A yes meanwhile starts afresh, and the old rows still go.
	usage.chooseUsage(true, file);
	respond = () => new Response(null, { status: 204 });
	await turn(LATER);
	expect(methods()).toEqual(["POST", "DELETE", "DELETE", "POST"]);
	const [first, , deleted, second] = sent.map((s) => s.body.id);
	expect(deleted).toBe(first as string);
	expect(second).not.toBe(first as string);
	expect(sent[2]?.body).toEqual({ id: first as string });

	usage.chooseUsage(false, file);
	await turn(LATER);
	await turn(NEXT_DAY);
	expect(methods().slice(4)).toEqual(["DELETE"]);
	expect(await Bun.file(file).json()).toMatchObject({ id: null, forget: [] });
});

// The report would otherwise arrive after its own deletion, and stay.
test("a no while a report is on its way stands, and deletes it after", async () => {
	usage.chooseUsage(true, file);
	let answer = (_: Response) => {};
	respond = () => new Promise((resolve) => (answer = resolve));
	const sending = turn(DAY);
	while (!sent.length) await Bun.sleep(5);
	usage.chooseUsage(false, file);
	const deleting = turn(DAY);
	await Bun.sleep(20);
	expect(methods()).toEqual(["POST"]);
	respond = () => new Response(null, { status: 204 });
	answer(new Response(null, { status: 204 }));
	await Promise.all([sending, deleting]);
	expect(usage.usageChoice(file)).toBe(false);
	expect(methods()).toEqual(["POST", "DELETE"]);
});

test("a file that can't be read is no yes", async () => {
	await Bun.write(file, '{"asked":true,"id":');
	await turn(DAY);
	expect(usage.usageChoice(file)).toBeNull();
	expect(sent).toEqual([]);
});

// As the image runs it, in a process whose fetch only takes notes. `id` is an
// owner's earlier yes.
const id = crypto.randomUUID();
const OIDC = {
	TILLIA_ADMIN_EMAIL: "",
	TILLIA_ADMIN_PASSWORD: "",
	TILLIA_OIDC_ISSUER: "https://id.example.com",
	TILLIA_OIDC_CLIENT_ID: "tillia",
	TILLIA_OIDC_CLIENT_SECRET: "secret",
};
const version = "GET https://tillia.dev/api/version";
const counted = `${version}?v=${pkg.version}`;
for (const [name, env, yes, expected] of [
	["before any answer", {}, false, [counted]],
	["after a yes", {}, true, [counted, "POST https://tillia.dev/api/usage"]],
	[
		"after a yes, in development",
		{ NODE_ENV: "development" },
		true,
		[] as string[],
	],
	// Not counted either way, and what was kept is deleted.
	[
		"with TILLIA_DO_NOT_TRACK=1",
		{ TILLIA_DO_NOT_TRACK: "1" },
		true,
		[version, "DELETE https://tillia.dev/api/usage"],
	],
	[
		"with OpenID Connect, where no owner could say no",
		OIDC,
		true,
		[counted, "DELETE https://tillia.dev/api/usage"],
	],
] as const) {
	test(`what the server sends ${name}`, async () => {
		const data = await mkdtemp(join(dir, "image-"));
		const saved = join(data, "usage-report.json");
		if (yes)
			await Bun.write(
				saved,
				JSON.stringify({ asked: true, id, day: null, forget: [] }),
			);
		const lib = (file: string) =>
			JSON.stringify(join(import.meta.dir, "../src/lib", file));
		const child = Bun.spawn(
			[
				process.execPath,
				"-e",
				`const sent = [];
				globalThis.fetch = async (url, init) => {
					sent.push((init?.method ?? "GET") + " " + url);
					return new Response(init?.method ? null : "0.0.1");
				};
				console.log = () => {};
				const { startUpdateCheck } = await import(${lib("update-check.ts")});
				const { startUsageReports } = await import(${lib("usage-report.ts")});
				startUpdateCheck();
				startUsageReports();
				await Bun.sleep(300);
				process.stdout.write(JSON.stringify(sent), () => process.exit(0));`,
			],
			{
				cwd: data,
				env: {
					PATH: Bun.env.PATH ?? "",
					...SETTINGS,
					NODE_ENV: "production",
					DB_FILE_NAME: join(data, "sqlite.db"),
					...env,
				},
				stdout: "pipe",
			},
		);
		const out = JSON.parse(await new Response(child.stdout).text());
		expect(out.sort()).toEqual([...expected].sort());
		// Removing the setting later must not bring the reports back.
		if (expected.some((e) => e.startsWith("DELETE")))
			expect(await Bun.file(saved).json()).toMatchObject({
				id: null,
				forget: [],
			});
	});
}
