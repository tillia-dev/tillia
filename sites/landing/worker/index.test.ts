/**
 * The update check is on by default in every Tillia server, on the promise
 * that only totals are kept (sites/docs/operations.mdx). These hold the Worker
 * to it on a real SQLite table, and check that counting never costs a server
 * its answer.
 */
import { Database } from "bun:sqlite";
import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { join } from "node:path";
import worker from "./index";

const migration = await Bun.file(
	join(import.meta.dir, "../migrations/0001_update_checks.sql"),
).text();
const today = new Date().toISOString().slice(0, 10);
const realFetch = globalThis.fetch;

let db: Database;
let pending: Promise<unknown>[];
let github: () => Response;

beforeEach(() => {
	db = new Database(":memory:");
	db.run(migration);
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
			bind: (...values: string[]) => ({
				run: async () => db.query(sql).run(...values),
			}),
		}),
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
