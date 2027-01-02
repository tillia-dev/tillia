/**
 * The update check is on by default in every Tillia server, on the promise
 * that only totals are kept, and the usage report is on where an owner agreed
 * to what sites/docs/operations.mdx lists. These hold the Worker to both on a
 * real SQLite database, and check that counting never costs a server its
 * answer.
 */
import { Database } from "bun:sqlite";
import {
	afterEach,
	beforeEach,
	expect,
	mock,
	setSystemTime,
	spyOn,
	test,
} from "bun:test";
import { join } from "node:path";
import worker from "./index";

const migrations = await Promise.all(
	["0001_update_checks.sql", "0002_usage_reports.sql"].map((name) =>
		Bun.file(join(import.meta.dir, "../migrations", name)).text(),
	),
);
// The report owners are shown before they agree: the Worker takes that one.
const docs = await Bun.file(
	join(import.meta.dir, "../../docs/operations.mdx"),
).text();
const promised = JSON.parse(
	docs.match(/```json\n([\s\S]*?)```/)?.[1] ?? "",
) as Record<string, unknown> & { id: string };
const today = new Date().toISOString().slice(0, 10);
const realFetch = globalThis.fetch;

let db: Database;
let pending: Promise<unknown>[];
let github: () => Response;

beforeEach(() => {
	db = new Database(":memory:");
	// As D1 has it; SQLite itself starts with it off.
	db.run("PRAGMA foreign_keys = ON");
	for (const sql of migrations) db.run(sql);
	pending = [];
	github = () => Response.json({ ".": "0.7.0" });
	globalThis.fetch = mock(async () => github()) as unknown as typeof fetch;
	spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
	globalThis.fetch = realFetch;
});

const env = {
	ASSETS: { fetch: async () => new Response("the static site") },
	STATS: {
		prepare: (sql: string) => ({
			bind: (...values: (string | number)[]) => ({
				run: async () => db.query(sql).run(...values),
			}),
		}),
		// D1 runs a batch as one transaction.
		batch: async (statements: { run(): Promise<unknown> }[]) => {
			db.run("BEGIN");
			try {
				for (const s of statements) await s.run();
				db.run("COMMIT");
			} catch (error) {
				db.run("ROLLBACK");
				throw error;
			}
		},
	},
};

async function ask(path: string, init?: RequestInit) {
	const res = await worker.fetch(
		new Request(`https://tillia.dev${path}`, init),
		env,
		{ waitUntil: (p) => void pending.push(p) },
	);
	await Promise.all(pending);
	return res;
}
const kept = () => db.query("SELECT * FROM update_checks").all();

const report = (body: unknown, method = "POST") =>
	ask("/api/usage", {
		method,
		headers: { "CF-Connecting-IP": "203.0.113.1", "User-Agent": "tillia" },
		body: JSON.stringify(body),
	});
const TABLES = ["hosts", "host_usage", "host_updates", "host_integrations"];
const reports = () =>
	Object.fromEntries(
		TABLES.map((t) => [t, db.query(`SELECT * FROM ${t}`).all()]),
	);
const nothing = Object.fromEntries(TABLES.map((t) => [t, []]));
const onDay = async (day: string, run: () => Promise<unknown>) => {
	setSystemTime(new Date(`${day}T12:00:00Z`));
	await run();
	setSystemTime();
};

test("servers on one version share one row: a total, nothing about any of them", async () => {
	for (const ip of ["203.0.113.1", "203.0.113.2"])
		await ask("/api/version?v=0.6.0", {
			headers: { "CF-Connecting-IP": ip, "User-Agent": "tillia" },
		});
	await ask("/api/version?v=0.5.1");
	expect(kept()).toEqual([
		{ day: today, version: "0.6.0", checks: 2 },
		{ day: today, version: "0.5.1", checks: 1 },
	]);
});

test("nothing but a version can be stored", async () => {
	for (const path of [
		"/api/version",
		"/api/version?v=",
		"/api/version?v=ada@example.com",
		"/api/version?v=0.6.0-from-my-house",
		"/api/version?v=1234.0.0",
	])
		expect((await ask(path)).status).toBe(200);
	await ask("/api/version?v=0.6.0", { method: "HEAD" });
	expect(kept()).toEqual([]);
});

test("a server gets its answer even when it can't be counted", async () => {
	db.run("DROP TABLE update_checks");
	const res = await ask("/api/version?v=0.6.0");
	// The bare version: a server compares the whole body with Bun.semver.
	expect(await res.text()).toBe("0.7.0");
	// A cached answer would leave the next server uncounted.
	expect(res.headers.get("Cache-Control")).toBe("no-store");
});

test("GitHub being down or changed is an error, never a wrong version", async () => {
	for (const answer of [
		() => new Response("rate limited", { status: 429 }),
		() => Response.json({}),
	]) {
		github = answer;
		expect((await ask("/api/version?v=0.6.0")).status).toBe(502);
	}
	expect(kept()).toEqual([{ day: today, version: "0.6.0", checks: 2 }]);
});

test("the Worker keeps no request logs, which would hold IP addresses", async () => {
	const config = Bun.JSONC.parse(
		await Bun.file(join(import.meta.dir, "../wrangler.jsonc")).text(),
	) as { observability: { logs: object; traces: object } };
	expect(config.observability.logs).toMatchObject({ invocation_logs: false });
	expect(config.observability.traces).toEqual({ enabled: false });
});

test("the documented report is taken, and its fields and the day are all that's kept", async () => {
	expect((await report(promised)).status).toBe(204);
	expect(reports()).toEqual({
		hosts: [
			{ id: promised.id, cpu: "arm64", first_day: today, last_day: today },
		],
		host_usage: [
			{
				host: promised.id,
				day: today,
				members: "2-5",
				documents: 1,
				mcp: 0,
				sync_alerts: 1,
				new_design: 0,
			},
		],
		host_updates: [{ host: promised.id, day: today, version: "0.7.0" }],
		host_integrations: ["garmin", "withings"].map((vendor) => ({
			host: promised.id,
			vendor,
			first_day: today,
			last_day: today,
		})),
	});
});

// The docs say where each thing is kept: a table they don't name is a secret.
test("every table is in the docs", () => {
	const tables = db
		.query<{ name: string }, []>(
			"SELECT name FROM sqlite_master WHERE type = 'table'",
		)
		.all()
		.map((t) => t.name)
		.filter((t) => t !== "update_checks");
	expect(tables.sort()).toEqual([...TABLES].sort());
	for (const table of tables) expect(docs).toContain(`| \`${table}\` |`);
});

test("anything beyond the promised fields and values is refused, not trimmed", async () => {
	const features = promised.features as object;
	for (const body of [
		undefined,
		[],
		{ ...promised, email: "ada@example.com" },
		{ ...promised, features: { ...features, cycle: true } },
		{ ...promised, features: { ...features, mcp: "ada" } },
		{ ...promised, members: "3" },
		{ ...promised, version: "0.7.0-adas-server" },
		{ ...promised, cpu: "Ada's NAS" },
		{ ...promised, integrations: ["garmin", "clue"] },
		{ ...promised, integrations: ["garmin", "garmin"] },
		{ ...promised, id: "ada.example.com" },
	])
		expect((await report(body)).status).toBe(400);
	expect(reports()).toEqual(nothing);
});

test("a report sent twice in a day is one; updates are the days a version changed", async () => {
	const on = (version: string, integrations: string[]) => () =>
		report({ ...promised, version, integrations });
	await onDay("2027-01-01", on("0.7.0", ["garmin"]));
	await onDay("2027-01-01", on("0.7.0", ["garmin"]));
	await onDay("2027-01-02", on("0.7.0", ["whoop"]));
	await onDay("2027-01-03", on("0.8.0", ["whoop"]));
	// Back to a version it has been on: also a change.
	await onDay("2027-01-04", on("0.7.0", ["whoop"]));

	const { hosts, host_usage, host_updates, host_integrations } = reports();
	expect(hosts).toMatchObject([
		{ first_day: "2027-01-01", last_day: "2027-01-04" },
	]);
	expect(host_usage).toHaveLength(4);
	expect(host_updates).toMatchObject([
		{ day: "2027-01-01", version: "0.7.0" },
		{ day: "2027-01-03", version: "0.8.0" },
		{ day: "2027-01-04", version: "0.7.0" },
	]);
	expect(host_integrations).toMatchObject([
		{ vendor: "garmin", first_day: "2027-01-01", last_day: "2027-01-01" },
		{ vendor: "whoop", first_day: "2027-01-02", last_day: "2027-01-04" },
	]);
});

test("a no deletes everything about that install, and only that one", async () => {
	const other = { ...promised, id: "b".repeat(64) };
	await report(other);
	const before = reports();
	await report(promised);
	expect((await report({ id: promised.id }, "DELETE")).status).toBe(204);
	expect(reports()).toEqual(before);
	// Asked again after an answer that got lost.
	expect((await report({ id: promised.id }, "DELETE")).status).toBe(204);
});

test("nothing is kept longer than the docs say: 13 months", async () => {
	expect(docs).toContain("Daily rows are deleted after 13 months");
	const gone = { ...promised, id: "c".repeat(64) };
	await onDay("2026-01-10", () => report(gone));
	await onDay("2026-01-10", () => report(promised));
	await onDay("2026-06-01", () => report(promised));
	await onDay("2027-02-11", () => worker.scheduled(undefined, env));
	expect(reports()).toMatchObject({
		hosts: [{ id: promised.id }],
		host_usage: [{ host: promised.id, day: "2026-06-01" }],
		// The version it is on, however long ago it got there.
		host_updates: [{ host: promised.id, day: "2026-01-10" }],
	});
});

// A server takes any success as kept, or as deleted.
test("a report or deletion that fails says so, to be sent again", async () => {
	db.run("DROP TABLE host_integrations");
	expect((await report(promised)).status).toBe(503);
	db.run("DROP TABLE hosts");
	expect((await report({ id: promised.id }, "DELETE")).status).toBe(503);
	expect((await ask("/api/usage")).status).toBe(405);
});
