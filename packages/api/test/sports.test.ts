/**
 * Every Garmin sport is synced and shown: a type Tillia doesn't know is
 * "other", never dropped; a connection from before that reads its whole list
 * once; and none of it reaches another member. A local server stands in for
 * the garmin service.
 */
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	spyOn,
	test,
} from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import dayjs from "dayjs";
import { eq } from "drizzle-orm";
import { fakeIdp } from "./fake-idp.ts";

const ORIGIN = "https://tillia.test";
const client = { id: "tillia", secret: "tillia-test-secret-tillia-test" };
const ada = { sub: "ada", email: "ada@example.com", name: "Ada King" };
const grace = { sub: "grace", email: "grace@example.com", name: "Grace H" };
const bert = { sub: "bert", email: "bert@example.com", name: "Bert" };

spyOn(console, "log").mockImplementation(() => {});
spyOn(console, "error").mockImplementation(() => {});

let dir: string;
let idp: Awaited<ReturnType<typeof fakeIdp>>;
let app: typeof import("../src/app.ts").app;
let garmin: Bun.Server<undefined>;

/** What the stand-in Garmin lists, whether it fails, and what it was asked. */
const upstream = {
	activities: [] as Record<string, unknown>[],
	failing: false,
	ranges: [] as URLSearchParams[],
};

/** Noon UTC, `days` days ago, as the service writes a time. */
const ago = (days: number) =>
	`${new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)} 12:00:00`;

const activity = (
	id: number,
	typeKey: string | null,
	days: number,
	extra: Record<string, unknown> = {},
) => ({
	activity_id: id,
	type_key: typeKey,
	start_time_local: ago(days),
	start_time_gmt: ago(days),
	duration_s: 3600,
	...extra,
});

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "tillia-sports-test-"));
	idp = await fakeIdp(client);
	garmin = Bun.serve({
		port: 0,
		fetch(req) {
			const url = new URL(req.url);
			if (url.pathname === "/update-credentials")
				return Response.json({ status: "success" });
			if (url.pathname !== "/activities/range" || upstream.failing)
				return new Response("{}", { status: 500 });
			upstream.ranges.push(url.searchParams);
			return Response.json(upstream.activities);
		},
	});
	Object.assign(Bun.env, {
		DB_FILE_NAME: join(dir, "sqlite.db"),
		ORIGIN,
		TILLIA_OIDC_ISSUER: idp.issuer,
		TILLIA_OIDC_CLIENT_ID: client.id,
		TILLIA_OIDC_CLIENT_SECRET: client.secret,
		ENCRYPTION_KEY:
			"3f9a1c0e7b2d4f6a8c1e3b5d7f9a2c4e6b8d0f1a3c5e7b9d2f4a6c8e0b1d3f5a",
		GARMIN_ADMIN_KEY: "garmin-admin",
		GARMIN_API_URL: garmin.url.origin,
		AI_BASE_URL: "",
	});
	({ app } = await import("../src/app.ts"));
	const { db } = await import("../src/db/index.ts");
	const schema = await import("../src/db/schema.ts");
	for (const user of [ada, grace, bert])
		await db.insert(schema.users).values({
			id: user.sub,
			name: user.name,
			email: user.email,
			password: "",
			apiKeyHash: `unused-${user.sub}`,
		});
});

afterAll(async () => {
	garmin.stop(true);
	idp.stop();
	await rm(dir, { recursive: true, force: true });
});

beforeEach(async () => {
	const { db } = await import("../src/db/index.ts");
	const schema = await import("../src/db/schema.ts");
	await db.delete(schema.jobs);
	await db.delete(schema.activities);
	await db.delete(schema.integrations);
	upstream.activities = [];
	upstream.failing = false;
	upstream.ranges = [];
});

const request = (path: string, init?: RequestInit) =>
	app.request(new URL(path, ORIGIN), init);
const as = async (user: typeof ada) => ({
	Authorization: `Bearer ${await idp.accessToken(user, ORIGIN)}`,
	Origin: ORIGIN,
});
const get = async <T>(user: typeof ada, path: string) => {
	const res = await request(path, { headers: await as(user) });
	expect(res.status).toBe(200);
	return (await res.json()) as T;
};

/** A Garmin connection; `backfilled: null` is one made before every sport was asked for. */
async function connection(user: typeof ada, backfilled?: null) {
	const { db } = await import("../src/db/index.ts");
	const schema = await import("../src/db/schema.ts");
	const { encrypt } = await import("../src/utils/crypto.ts");
	const [row] = await db
		.insert(schema.integrations)
		.values({
			vendor: "garmin",
			userId: user.sub,
			garminEmail: encrypt(user.email),
			garminPassword: encrypt("pw"),
			activitiesBackfilledAt: backfilled,
		})
		.returning();
	if (!row) throw new Error("no integration");
	return row;
}

async function reread(id: string) {
	const { db } = await import("../src/db/index.ts");
	const schema = await import("../src/db/schema.ts");
	const [row] = await db
		.select()
		.from(schema.integrations)
		.where(eq(schema.integrations.id, id));
	if (!row) throw new Error("no integration");
	return row;
}

/** One sync of the connection as it is stored now. */
async function sync(id: string) {
	const { GarminClient } = await import("../src/lib/garmin/sdk.ts");
	const result = await new GarminClient().syncActivities(await reread(id));
	return result.isOk();
}

type List = {
	activities: { id: string; typeKey: string; name: string | null }[];
	total: number;
};
const typesIn = (list: List) => list.activities.map((a) => a.typeKey).sort();

describe("kindOf", () => {
	test("maps variants to their sport and everything else to other", async () => {
		const { kindOf } = await import("../src/lib/garmin/constants.ts");
		expect(kindOf("track_running")).toBe("running");
		expect(kindOf("gravel_cycling")).toBe("cycling");
		expect(kindOf("lap_swimming")).toBe("swimming");
		expect(kindOf("hiking")).toBe("walking");
		expect(kindOf("underwater_hockey")).toBe("other");
		// Not one of Object's own members.
		expect(kindOf("constructor")).toBe("other");
	});
});

describe("syncing every sport", () => {
	test("keeps a type Tillia doesn't know, and an activity with none, as other", async () => {
		const { id } = await connection(ada);
		upstream.activities = [
			activity(1, "underwater_hockey", 1),
			activity(2, null, 2),
			activity(3, "hiking", 3),
			activity(4, "running", 4),
		];
		expect(await sync(id)).toBe(true);
		expect(upstream.ranges.at(-1)?.has("type")).toBe(false);

		expect(typesIn(await get<List>(ada, "/api/activities"))).toEqual([
			"hiking",
			"other",
			"running",
			"underwater_hockey",
		]);
		const of = async (kinds: string) =>
			typesIn(await get<List>(ada, `/api/activities?kinds=${kinds}`));
		expect(await of("other")).toEqual(["other", "underwater_hockey"]);
		expect(await of("other,walking")).toEqual([
			"hiking",
			"other",
			"underwater_hockey",
		]);
		expect(await of("walking")).toEqual(["hiking"]);
		expect(await of("curling")).toEqual([]);

		const summary = await get<{
			sports: string[];
			current: { sessions: number };
		}>(ada, "/api/activities/summary");
		expect(summary.sports.sort()).toEqual(["other", "running", "walking"]);
		expect(summary.current.sessions).toBe(4);

		// An unknown sport's time is not counted as running.
		const months = await get<
			{ running: number; walking: number; other: number }[]
		>(ada, "/api/activities/monthly?months=2");
		const total = (key: "running" | "walking" | "other") =>
			months.reduce((sum, m) => sum + m[key], 0);
		expect([total("running"), total("walking"), total("other")]).toEqual([
			60, 60, 120,
		]);
	});
});

describe("a connection from before every sport was asked for", () => {
	const starts = () => upstream.ranges.map((r) => r.get("start"));
	const weekBefore = (days: number) =>
		dayjs(`${ago(days).replace(" ", "T")}Z`)
			.subtract(1, "week")
			.format("YYYY-MM-DD");

	/** A run stored by the old sync, two days ago. */
	async function oldRun(integrationId: string) {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const at = new Date(Date.now() - 2 * 86_400_000);
		await db.insert(schema.activities).values({
			garminActivityId: "4",
			typeKey: "running",
			startTimeLocal: at,
			startTimeGmt: at,
			userId: ada.sub,
			integrationId,
		});
	}

	test("reads the whole list once, then resumes from the newest of any sport", async () => {
		const { id } = await connection(ada, null);
		await oldRun(id);
		upstream.activities = [activity(5, "hiking", 1)];
		expect(await sync(id)).toBe(true);
		expect((await reread(id)).activitiesBackfilledAt).toBeInstanceOf(Date);
		expect(await sync(id)).toBe(true);
		expect(starts()).toEqual(["2010-01-01", weekBefore(1)]);
	});

	test("a failed read leaves it to be done again", async () => {
		const { id } = await connection(ada, null);
		await oldRun(id);
		upstream.failing = true;
		expect(await sync(id)).toBe(false);
		expect((await reread(id)).activitiesBackfilledAt).toBeNull();
		upstream.failing = false;
		expect(await sync(id)).toBe(true);
		expect(starts()).toEqual(["2010-01-01"]);
	});

	// A reconnect queues an import that starts at the newest reading. Taken as
	// the floor, it would lose every older ride and swim for good.
	test.each([
		["the member's floor", "2024-05-10", "2024-05-10"],
		["no floor", null, "2010-01-01"],
	])("after a reconnect still goes back to %s", async (_, given, start) => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { id } = await connection(ada, null);
		const job = (startDate: string | null, created: string) => ({
			kind: "import" as const,
			status: "done" as const,
			startDate,
			userId: ada.sub,
			integrationId: id,
			createdAt: new Date(created),
		});
		await db
			.insert(schema.jobs)
			.values([job(given, "2026-01-01"), job("2026-02-01", "2026-02-02")]);
		expect(await sync(id)).toBe(true);
		expect(starts()).toEqual([start]);
	});

	test("a sync from a given date doesn't count as that one read", async () => {
		const { GarminClient } = await import("../src/lib/garmin/sdk.ts");
		const { id } = await connection(ada, null);
		await new GarminClient().syncActivities(await reread(id), {
			from: new Date("2026-03-04T12:00:00Z"),
		});
		expect((await reread(id)).activitiesBackfilledAt).toBeNull();
	});

	test("a new connection starts with it done", async () => {
		const res = await request("/api/garmin/connect", {
			method: "POST",
			headers: { ...(await as(bert)), "Content-Type": "application/json" },
			body: JSON.stringify({ email: bert.email, password: "pw" }),
		});
		expect(res.status).toBe(201);
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const [row] = await db
			.select()
			.from(schema.integrations)
			.where(eq(schema.integrations.userId, bert.sub));
		expect(row?.activitiesBackfilledAt).toBeInstanceOf(Date);
		// The queued import's measurements are refused here; let it end.
		for (let i = 0; i < 1000; i++) {
			const [job] = await db.select().from(schema.jobs);
			if (job?.status === "done" || job?.status === "failed") return;
			await Bun.sleep(10);
		}
		throw new Error("the import didn't end");
	});
});

describe("one member's sports are not another's", () => {
	test("in the list, the totals, one activity, fitness and MCP", async () => {
		const mine = await connection(ada);
		upstream.activities = [
			activity(1, "road_biking", 1, {
				name: "Ada's ride",
				activity_training_load: 100,
			}),
			activity(2, "underwater_hockey", 2, {
				name: "Ada's hockey",
				activity_training_load: 50,
			}),
		];
		await sync(mine.id);
		const theirs = await connection(grace);
		upstream.activities = [activity(9, "running", 1)];
		await sync(theirs.id);

		const listed = await get<List>(ada, "/api/activities");
		expect(listed.total).toBe(2);
		for (const kinds of ["", "?kinds=cycling", "?kinds=other"]) {
			const seen = await get<List>(grace, `/api/activities${kinds}`);
			expect(typesIn(seen)).toEqual(kinds ? [] : ["running"]);
		}
		for (const { id } of listed.activities) {
			const res = await request(`/api/activities/${id}`, {
				headers: await as(grace),
			});
			expect(res.status).toBe(404);
		}

		const summary = await get<{
			sports: string[];
			current: { sessions: number };
		}>(grace, "/api/activities/summary");
		expect(summary.sports).toEqual(["running"]);
		expect(summary.current.sessions).toBe(1);

		const months = await get<{ cycling: number; other: number }[]>(
			grace,
			"/api/activities/monthly?months=2",
		);
		expect(months.reduce((sum, m) => sum + m.cycling + m.other, 0)).toBe(0);

		type Fitness = { start: string | null; days: { load: number }[] };
		const loads = (f: Fitness) => f.days.reduce((sum, d) => sum + d.load, 0);
		expect(loads(await get<Fitness>(ada, "/api/activities/fitness"))).toBe(150);
		expect(await get<Fitness>(grace, "/api/activities/fitness")).toMatchObject({
			start: null,
			days: [],
		});

		const res = await request("/mcp", {
			method: "POST",
			headers: {
				...(await as(grace)),
				"Content-Type": "application/json",
				Accept: "application/json, text/event-stream",
			},
			body: JSON.stringify({
				jsonrpc: "2.0",
				id: 1,
				method: "tools/call",
				params: { name: "list_activities", arguments: {} },
			}),
		});
		const raw = await res.text();
		expect(raw).toContain("running");
		expect(raw).not.toContain("Ada's");
	});
});

describe("GET /api/activities/fitness", () => {
	/** One session of load 10 on each of `days`, days ago. */
	async function sessions(days: number[]) {
		const { id } = await connection(ada);
		upstream.activities = days.map((d) =>
			activity(d + 1, "running", d, { activity_training_load: 10 }),
		);
		await sync(id);
	}

	test("models the whole history and returns its last 365 days", async () => {
		await sessions([500]);
		const fitness = await get<{ start: string; days: { fitness: number }[] }>(
			ada,
			"/api/activities/fitness",
		);
		expect(fitness.start).toBe(ago(500).slice(0, 10));
		expect(fitness.days).toHaveLength(365);
		// Not restarted at the window: the old session still shows, faintly.
		expect(fitness.days[0]?.fitness).toBeGreaterThan(0);
	});

	test("is as of the caller's date, and refuses one in the future", async () => {
		await sessions([10, 1]);
		const fitness = await get<{ days: { date: string }[] }>(
			ada,
			`/api/activities/fitness?today=${ago(5).slice(0, 10)}`,
		);
		expect(fitness.days.at(-1)?.date).toBe(ago(5).slice(0, 10));
		const res = await request("/api/activities/fitness?today=9999-12-31", {
			headers: await as(ada),
		});
		expect(res.status).toBe(400);
	});
});

describe("training load for the strain flag", () => {
	test("minutes stand in for a missing load only for runs and strength", async () => {
		const { id } = await connection(ada);
		upstream.activities = [
			activity(1, "hiking", 1, { duration_s: 18_000 }),
			activity(2, "golf", 2, { duration_s: 18_000 }),
			activity(3, "trail_running", 3),
			activity(4, "strength_training", 4),
			activity(5, "cycling", 5, { activity_training_load: 70 }),
		];
		await sync(id);
		const { loadTraining } = await import("../src/lib/flags-store.ts");
		const loads = await loadTraining(ada.sub, dayjs().format("YYYY-MM-DD"));
		expect(
			loads.sort((a, b) => b.date.localeCompare(a.date)).map((l) => l.load),
		).toEqual([0, 0, 60, 60, 70]);
	});
});
