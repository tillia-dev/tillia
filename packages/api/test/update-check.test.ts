/**
 * The version check is the one request a server makes that nobody set up. What
 * must hold: it says this version and nothing about who runs it, a server
 * counts once a day however often it restarts, and a tillia.dev that is down
 * or wrong changes nothing.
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

let dir: string;
let file: string;
let url: string;
let server: ReturnType<typeof Bun.serve>;
let asked: {
	method: string;
	query: string;
	headers: Record<string, string>;
	body: string;
}[];
let respond: () => Response;
let check: typeof import("../src/lib/update-check.ts");

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "tillia-update-test-"));
	Object.assign(Bun.env, {
		DB_FILE_NAME: join(dir, "sqlite.db"),
		ORIGIN: "https://my-private-server.test",
		TILLIA_ADMIN_EMAIL: "owner@example.com",
		TILLIA_ADMIN_PASSWORD: "a-long-owner-password",
		ENCRYPTION_KEY:
			"3f9a1c0e7b2d4f6a8c1e3b5d7f9a2c4e6b8d0f1a3c5e7b9d2f4a6c8e0b1d3f5a",
	});
	check = await import("../src/lib/update-check.ts");
	server = Bun.serve({
		port: 0,
		fetch: async (request) => {
			asked.push({
				method: request.method,
				query: new URL(request.url).search,
				headers: Object.fromEntries(request.headers),
				body: await request.text(),
			});
			return respond();
		},
	});
	url = new URL("/version.json", server.url).href;
});

beforeEach(async () => {
	asked = [];
	respond = () => Response.json({ latest: "999.0.0" });
	file = join(dir, `${crypto.randomUUID()}.json`);
});

afterAll(async () => {
	await server.stop(true);
	await rm(dir, { recursive: true, force: true });
});

test("the request is this version, and nothing about the server or its members", async () => {
	await check.checkForUpdate({ file, url, now: DAY });

	expect(asked).toEqual([
		{
			method: "GET",
			query: `?v=${pkg.version}`,
			body: "",
			// Every header, so one added later has to be added here too.
			headers: {
				accept: "*/*",
				"accept-encoding": expect.any(String),
				connection: "keep-alive",
				host: server.url.host,
				"user-agent": "tillia",
			},
		},
	]);
});

test("once a day however often it restarts: a second ask would count as a second server", async () => {
	await check.checkForUpdate({ file, url, now: DAY });
	await check.checkForUpdate({ file, url, now: LATER });
	expect(asked).toHaveLength(1);
	// The answer outlives the restart, though nothing asked again.
	expect(check.newVersion()).toBe("999.0.0");

	await check.checkForUpdate({ file, url, now: NEXT_DAY });
	expect(asked).toHaveLength(2);
});

test("a failure waits for the next day, and keeps what was known", async () => {
	await check.checkForUpdate({ file, url, now: DAY });
	respond = () => new Response("down", { status: 502 });
	await check.checkForUpdate({ file, url, now: NEXT_DAY });
	await check.checkForUpdate({ file, url, now: NEXT_DAY });
	expect(asked).toHaveLength(2);
	expect(check.newVersion()).toBe("999.0.0");
});

test("only a newer release is offered", async () => {
	for (const latest of [pkg.version, "0.0.1"]) {
		respond = () => Response.json({ latest });
		await check.checkForUpdate({
			file: `${file}-${latest}`,
			url,
			now: DAY,
		});
		expect(check.newVersion()).toBeNull();
	}
});

// Run as the image runs it (NODE_ENV=production), in a process whose fetch only
// takes notes: whoever turns the check off has to be able to trust that.
for (const [setting, asks] of [
	[undefined, true],
	["on", true],
	["off", false],
] as const) {
	test(`TILLIA_UPDATE_CHECK=${setting ?? "(unset)"}: ${asks ? "asks tillia.dev" : "sends nothing"}`, async () => {
		const data = await mkdtemp(join(dir, "image-"));
		const { TILLIA_UPDATE_CHECK: _, ...env } = Bun.env;
		const child = Bun.spawn(
			[
				process.execPath,
				"-e",
				`const asked = [];
				globalThis.fetch = async (url) => {
					asked.push(String(url));
					return Response.json({ latest: "0.0.1" });
				};
				console.log = () => {};
				const { startUpdateCheck } = await import(${JSON.stringify(join(import.meta.dir, "../src/lib/update-check.ts"))});
				startUpdateCheck();
				await Bun.sleep(200);
				process.stdout.write(JSON.stringify(asked), () => process.exit(0));`,
			],
			{
				cwd: data,
				env: {
					...env,
					NODE_ENV: "production",
					DB_FILE_NAME: join(data, "sqlite.db"),
					...(setting && { TILLIA_UPDATE_CHECK: setting }),
				},
				stdout: "pipe",
			},
		);
		expect(JSON.parse(await new Response(child.stdout).text())).toEqual(
			asks ? [`https://tillia.dev/version.json?v=${pkg.version}`] : [],
		);
	});
}

// The web app links to the release by this string.
test("an answer that isn't a version is ignored", async () => {
	for (const latest of ["999.0.0/../../evil", "v999.0.0", "", 999]) {
		respond = () => Response.json({ latest });
		await check.checkForUpdate({
			file: `${file}-${asked.length}`,
			url,
			now: DAY,
		});
		expect(check.newVersion()).toBeNull();
	}
	expect(asked).toHaveLength(4);
});
