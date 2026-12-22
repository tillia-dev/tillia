/**
 * A Withings history import, end to end with nothing real in it: the real
 * API (temp database, local sign-in) as a child process, and a Withings
 * stand-in (withings-fake.ts) whose account has weighings from 2024-01 on,
 * three a month, answered two to a page. The member connects through the
 * OAuth callback (which queues the import itself), then queues one again by
 * the API. Every weighing of every month must be stored once, from every
 * page, nothing before the first, and the walk must have stopped 12 empty
 * months before it.
 */
import { Database } from "bun:sqlite";
import { afterAll, beforeAll, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	FIRST_DATA,
	PAGE_SIZE,
	startWithingsFake,
	weighings,
} from "../withings-fake";

const OWNER = { email: "owner@example.com", password: "correct horse battery" };
const ENCRYPTION_KEY =
	"3f9a1c0e7b2d4f6a8c1e3b5d7f9a2c4e6b8d0f1a3c5e7b9d2f4a6c8e0b1d3f5a";
/** 12 empty months (2023-01 to 2023-12) after the first data: the next to import. */
const STOPPED_AT = "2022-12";

let dir: string;
let origin: string;
let server: Bun.Subprocess | undefined;
let serverLog: string;
const withings = startWithingsFake();

async function freePort() {
	const probe = Bun.serve({ port: 0, fetch: () => new Response() });
	const { port } = probe;
	probe.stop(true);
	return port;
}

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "tillia-e2e-withings-"));
	origin = `http://127.0.0.1:${await freePort()}`;
	serverLog = join(dir, "server.log");
	server = Bun.spawn(
		[process.execPath, join(import.meta.dir, "../../api/src/index.ts")],
		{
			// Not the api package's directory: Bun would load a .env found there.
			cwd: dir,
			env: {
				PATH: Bun.env.PATH ?? "",
				PORT: new URL(origin).port,
				ORIGIN: origin,
				DB_FILE_NAME: join(dir, "sqlite.db"),
				ENCRYPTION_KEY,
				TILLIA_ADMIN_EMAIL: OWNER.email,
				TILLIA_ADMIN_PASSWORD: OWNER.password,
				TILLIA_GARMIN: "off",
				WITHINGS_CLIENT_ID: "fake-client",
				WITHINGS_CLIENT_SECRET: "fake-secret",
				WITHINGS_API_URL: withings.url,
				AI_BASE_URL: "",
			},
			stdout: Bun.file(serverLog),
			stderr: Bun.file(serverLog),
		},
	);
	for (let i = 0; i < 200; i++) {
		const up = await fetch(`${origin}/health`).catch(() => undefined);
		if (up?.ok) return;
		await Bun.sleep(50);
	}
	throw new Error(`tillia didn't start: ${await readFile(serverLog, "utf8")}`);
});

afterAll(async () => {
	server?.kill();
	await server?.exited;
	withings.server.stop(true);
	if (Bun.env.E2E_KEEP) console.log(`kept ${dir}`);
	else await rm(dir, { recursive: true, force: true });
});

type Job = {
	status: string;
	error: string | null;
	cursor: string | null;
	empty_months: number;
	imported: number;
};

async function lastJob(db: Database, wanted: number): Promise<Job | null> {
	for (let i = 0; i < 600; i++) {
		const jobs = db
			.query<Job, []>(
				"select status, error, cursor, empty_months, imported from jobs order by created_at, rowid",
			)
			.all();
		const job = jobs[wanted - 1];
		if (job && (job.status === "done" || job.status === "failed")) return job;
		await Bun.sleep(100);
	}
	return null;
}

test("a Withings history import stores every weighing from every page, and stops 12 empty months on", async () => {
	const login = await fetch(`${origin}/auth/login`, {
		method: "POST",
		headers: { "Content-Type": "application/json", origin },
		body: JSON.stringify(OWNER),
	});
	expect(login.status).toBe(204);
	const cookie =
		login.headers
			.getSetCookie()
			.find((c) => c.startsWith("tillia_session="))
			?.split(";")[0] ?? "";
	const me = (await (
		await fetch(`${origin}/auth/me`, { headers: { cookie } })
	).json()) as { id: string };

	// Connect the way Withings sends the browser back: a code, and the state
	// /connect would have signed for this member.
	const initiated = `${me.id}:${Date.now()}`;
	const signature = createHmac("sha256", ENCRYPTION_KEY)
		.update(`withings-state:${initiated}`)
		.digest("base64url");
	const callback = await fetch(
		`${origin}/api/withings/callback?code=fake-code&state=${initiated}:${signature}`,
		{ headers: { cookie }, redirect: "manual" },
	);
	expect(callback.headers.get("location")).toContain("success=true");

	const db = new Database(join(dir, "sqlite.db"), { readonly: true });
	const first = await lastJob(db, 1);
	console.log(`connect's import: ${JSON.stringify(first)}`);
	expect(first).toMatchObject({ status: "done", error: null });

	// Again, by the API: what the app's "import history" does.
	const queued = await fetch(`${origin}/api/integrations/withings/import`, {
		method: "POST",
		headers: { origin, cookie },
	});
	expect(queued.status).toBe(202);
	const second = await lastJob(db, 2);
	expect(second).toMatchObject({ status: "done", error: null });

	const state = (
		(await (
			await fetch(`${origin}/api/integrations`, { headers: { cookie } })
		).json()) as { vendor: string; import: Record<string, unknown> }[]
	).find((i) => i.vendor === "withings")?.import;
	expect(state).toMatchObject({
		status: "done",
		cursor: STOPPED_AT,
		imported: weighings().length,
		error: null,
	});

	const total = weighings().length;
	for (const job of [first, second]) {
		expect(job?.cursor).toBe(STOPPED_AT);
		expect(job?.empty_months).toBe(12);
		expect(job?.imported).toBe(total);
	}

	const stored = db
		.query<{ month: string; n: number }, []>(
			`select strftime('%Y-%m', observed_at, 'unixepoch', 'localtime') as month, count(*) as n from observations where source = 'withings' and type = 'weight' group by 1`,
		)
		.all();
	const expected = new Map<string, number>();
	for (const date of weighings()) {
		const d = new Date(date * 1000);
		const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
		expected.set(key, (expected.get(key) ?? 0) + 1);
	}
	console.log(`months with weighings: ${stored.length}`);
	expect(Object.fromEntries(stored.map((r) => [r.month, r.n]))).toEqual(
		Object.fromEntries(expected),
	);
	expect(stored.every((r) => r.month >= FIRST_DATA)).toBe(true);

	// Paged: a month holds 3 weighings and a page 2, so some request used an offset.
	expect(PAGE_SIZE).toBeLessThan(3);
	expect(withings.requests.some((r) => r.offset === PAGE_SIZE)).toBe(true);
}, 120_000);
