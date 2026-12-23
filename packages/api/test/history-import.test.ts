/**
 * The history import: after connecting, an integration's data is imported one
 * month at a time from now backwards, so a member never has to know how far
 * back their data goes. What must hold: it stops after 12 months in a row
 * with nothing (and no sooner), never goes past a start date given as a
 * floor, a restart continues from the saved month instead of starting over,
 * Withings' paged answers are read to the end, and a member only ever queues
 * or sees their own import. Withings is a local server standing in for its
 * API (WITHINGS_API_URL); the walk itself is vendor-independent.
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
import { fakeIdp } from "./fake-idp.ts";

const ORIGIN = "https://tillia.test";
const client = { id: "tillia", secret: "tillia-test-secret-tillia-test" };
const ada = { sub: "ada", email: "ada@example.com", name: "Ada King" };
const grace = { sub: "grace", email: "grace@example.com", name: "Grace H" };

spyOn(console, "log").mockImplementation(() => {});
spyOn(console, "error").mockImplementation(() => {});

let dir: string;
let idp: Awaited<ReturnType<typeof fakeIdp>>;
let app: typeof import("../src/app.ts").app;
let withings: Bun.Server<undefined>;

/** What the stand-in Withings holds, the page size it answers with, and what it was asked. */
const upstream = {
	groups: [] as number[],
	pageSize: 100,
	requests: [] as { start: number; end: number; offset: number | null }[],
	/** Token refreshes, and the bearer each measure request carried. */
	refreshes: 0,
	bearers: [] as (string | null)[],
};

/** A month `back` months before this one, on its `day`, at noon, in unix seconds. */
const at = (back: number, day: number) =>
	dayjs().startOf("month").subtract(back, "month").date(day).hour(12).unix();
const month = (back: number) =>
	dayjs().startOf("month").subtract(back, "month").format("YYYY-MM");

function startWithings() {
	return Bun.serve({
		port: 0,
		async fetch(req) {
			const url = new URL(req.url);
			if (url.pathname === "/v2/oauth2") {
				upstream.refreshes++;
				return Response.json({
					status: 0,
					body: {
						userid: 42,
						access_token: "access",
						refresh_token: "refresh-next",
						scope: "user.metrics",
						expires_in: 10800,
					},
				});
			}
			if (url.pathname !== "/measure")
				return new Response("?", { status: 404 });
			const start = Number(url.searchParams.get("startdate"));
			const end = Number(url.searchParams.get("enddate"));
			const offset = url.searchParams.get("offset");
			upstream.bearers.push(req.headers.get("Authorization"));
			upstream.requests.push({
				start,
				end,
				offset: offset === null ? null : Number(offset),
			});
			const inRange = upstream.groups
				.filter((d) => d >= start && d <= end)
				.sort((a, b) => a - b);
			const from = Number(offset ?? 0);
			const page = inRange.slice(from, from + upstream.pageSize);
			const more = from + page.length < inRange.length;
			return Response.json({
				status: 0,
				body: {
					updatetime: 0,
					timezone: "UTC",
					...(more ? { more: 1, offset: from + page.length } : { more: 0 }),
					measuregrps: page.map((date) => ({
						grpid: date,
						attrib: 0,
						date,
						created: date,
						modified: date,
						category: 1,
						model: null,
						comment: null,
						measures: [{ value: 70000, type: 1, unit: -3 }],
					})),
				},
			});
		},
	});
}

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "tillia-history-test-"));
	idp = await fakeIdp(client);
	withings = startWithings();
	Object.assign(Bun.env, {
		DB_FILE_NAME: join(dir, "sqlite.db"),
		ORIGIN,
		TILLIA_OIDC_ISSUER: idp.issuer,
		TILLIA_OIDC_CLIENT_ID: client.id,
		TILLIA_OIDC_CLIENT_SECRET: client.secret,
		ENCRYPTION_KEY:
			"3f9a1c0e7b2d4f6a8c1e3b5d7f9a2c4e6b8d0f1a3c5e7b9d2f4a6c8e0b1d3f5a",
		WITHINGS_CLIENT_ID: "withings-client",
		WITHINGS_CLIENT_SECRET: "withings-secret",
		WITHINGS_API_URL: `http://127.0.0.1:${withings.port}`,
		GARMIN_API_URL: "http://127.0.0.1:9",
		AI_BASE_URL: "",
	});
	({ app } = await import("../src/app.ts"));
	const { db } = await import("../src/db/index.ts");
	const schema = await import("../src/db/schema.ts");
	for (const user of [ada, grace])
		await db.insert(schema.users).values({
			id: user.sub,
			name: user.name,
			email: user.email,
			password: "",
			apiKeyHash: `unused-${user.sub}`,
		});
});

afterAll(async () => {
	withings.stop(true);
	idp.stop();
	await rm(dir, { recursive: true, force: true });
});

beforeEach(async () => {
	const { db } = await import("../src/db/index.ts");
	const schema = await import("../src/db/schema.ts");
	await db.delete(schema.jobs);
	await db.delete(schema.observations);
	await db.delete(schema.integrations);
	upstream.groups = [];
	upstream.pageSize = 100;
	upstream.requests = [];
	upstream.refreshes = 0;
	upstream.bearers = [];
});

const as = async (user: typeof ada) => ({
	Authorization: `Bearer ${await idp.accessToken(user, ORIGIN)}`,
	// A bearer token is no cookie, but the guard still wants a same-origin POST.
	Origin: ORIGIN,
});
const json = { "Content-Type": "application/json" };
const request = (path: string, init?: RequestInit) =>
	app.request(new URL(path, ORIGIN), init);

type ImportState = {
	status: "queued" | "running" | "done" | "failed";
	cursor: string | null;
	imported: number;
	error: string | null;
	finishedAt: string | null;
};

/** A Withings connection; its access token has no known expiry unless given one. */
async function connectWithings(user: typeof ada, expiresAt?: Date) {
	const { db } = await import("../src/db/index.ts");
	const schema = await import("../src/db/schema.ts");
	const { encrypt } = await import("../src/utils/crypto.ts");
	const [row] = await db
		.insert(schema.integrations)
		.values({
			vendor: "withings",
			accessToken: encrypt("access"),
			refreshToken: encrypt("refresh"),
			externalUserId: "42",
			scope: "user.metrics",
			userId: user.sub,
			expiresAt,
		})
		.returning();
	if (!row) throw new Error("no integration");
	return row;
}

async function importOf(user: typeof ada, vendor = "withings") {
	const list = (await (
		await request("/api/integrations", { headers: await as(user) })
	).json()) as { vendor: string; import: ImportState | null }[];
	return list.find((i) => i.vendor === vendor)?.import;
}

/** Waits for `user`'s import to end, and says how. */
async function finished(user: typeof ada) {
	for (let i = 0; i < 500; i++) {
		const state = await importOf(user);
		if (state && (state.status === "done" || state.status === "failed"))
			return state;
		await Bun.sleep(20);
	}
	throw new Error("the import never finished");
}

const jobRow = async () => {
	const { db } = await import("../src/db/index.ts");
	const schema = await import("../src/db/schema.ts");
	const [job] = await db.select().from(schema.jobs);
	return job;
};

const storedMonths = async () => {
	const { db } = await import("../src/db/index.ts");
	const schema = await import("../src/db/schema.ts");
	const rows = await db.select().from(schema.observations);
	return rows.map((r) => dayjs(r.observedAt).format("YYYY-MM")).sort();
};

describe("walking back", () => {
	test("stops after 12 empty months in a row, not before: a gap shorter than that is crossed", async () => {
		// Data 3 and 5 months back, a gap of one between, then nothing.
		upstream.groups = [at(3, 10), at(3, 20), at(5, 15)];
		await connectWithings(ada);
		const queued = await request("/api/integrations/withings/import", {
			method: "POST",
			headers: await as(ada),
		});
		expect(queued.status).toBe(202);

		const state = await finished(ada);
		expect(state).toMatchObject({
			status: "done",
			imported: 3,
			error: null,
			// 5 back was the last with data; 6..17 are the 12 empty months.
			cursor: month(18),
		});
		expect(state.finishedAt).not.toBeNull();
		expect(await storedMonths()).toEqual([month(5), month(3), month(3)].sort());
		expect(await jobRow()).toMatchObject({ emptyMonths: 12, imported: 3 });

		// Newest first, one month per request, and not a month further than it must.
		const starts = upstream.requests.map((r) => r.start);
		expect(starts[0]).toBe(dayjs().startOf("month").unix());
		expect(Math.min(...starts)).toBe(
			dayjs(`${month(17)}-01`)
				.startOf("month")
				.unix(),
		);
	});

	test("data after a gap resets the count: 11 empty months, then more data, keeps going", async () => {
		upstream.groups = [at(1, 10), at(12, 10), at(24, 10)];
		await connectWithings(ada);
		await request("/api/integrations/withings/import", {
			method: "POST",
			headers: await as(ada),
		});
		const state = await finished(ada);
		// 1 and 12 are 10 and 11 empty months apart (2..11, 13..23): under the limit.
		expect(state.imported).toBe(3);
		expect(state.cursor).toBe(month(37));
	});

	test("a start date is a floor: its month is the last one imported, from that day", async () => {
		// Data every month for years, and one in the floor's month before its day.
		upstream.groups = [
			...Array.from({ length: 30 }, (_, i) => at(i + 1, 20)),
			at(5, 5),
		];
		await connectWithings(ada);
		const floor = dayjs(`${month(5)}-10`).format("YYYY-MM-DD");
		const queued = await request("/api/integrations/withings/import", {
			method: "POST",
			headers: { ...(await as(ada)), ...json },
			body: JSON.stringify({ startDate: floor }),
		});
		expect(queued.status).toBe(202);

		const state = await finished(ada);
		expect(state).toMatchObject({
			status: "done",
			imported: 5,
			cursor: month(6),
		});
		expect(await storedMonths()).toEqual([1, 2, 3, 4, 5].map(month).sort());
		// Nothing before the floor day was even asked for.
		expect(Math.min(...upstream.requests.map((r) => r.start))).toBe(
			dayjs(floor).unix(),
		);
	});

	test("an import queued while one runs is that one, not a second walk", async () => {
		upstream.groups = [at(2, 10)];
		await connectWithings(ada);
		const send = async () =>
			request("/api/integrations/withings/import", {
				method: "POST",
				headers: await as(ada),
			});
		const first = await send();
		const second = await send();
		expect([first.status, second.status]).toEqual([202, 202]);
		await finished(ada);
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		expect(await db.select().from(schema.jobs)).toHaveLength(1);
	});

	test("a month that fails stops the import there, to be tried again", async () => {
		await connectWithings(ada);
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { eq } = await import("drizzle-orm");
		await db
			.update(schema.integrations)
			.set({ refreshToken: null })
			.where(eq(schema.integrations.userId, ada.sub));
		await request("/api/integrations/withings/import", {
			method: "POST",
			headers: await as(ada),
		});
		const state = await finished(ada);
		expect(state.status).toBe("failed");
		expect(state.error).toContain("Reconnect it");
		// Nothing saved as done: the failed month is still the cursor.
		expect(state.cursor).toBeNull();
	});
});

describe("a restart", () => {
	test("carries on from the saved month, not from this one", async () => {
		// The server stopped with 10 months done, 3 of them empty, 7 stored.
		upstream.groups = [at(11, 10), at(12, 10)];
		const integration = await connectWithings(ada);
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		await db.insert(schema.jobs).values({
			kind: "import",
			status: "running",
			userId: ada.sub,
			integrationId: integration.id,
			cursor: month(10),
			emptyMonths: 3,
			imported: 7,
		});
		const { resumeJobs } = await import("../src/lib/jobs.ts");
		await resumeJobs();

		const state = await finished(ada);
		expect(state).toMatchObject({
			status: "done",
			// 7 already counted, and the two groups found now.
			imported: 9,
			// 13..24 are the 12 empty months after the last data.
			cursor: month(25),
		});
		// The months before the cursor were not read again.
		expect(Math.max(...upstream.requests.map((r) => r.end))).toBeLessThan(
			dayjs(`${month(9)}-01`).unix(),
		);
	});

	test("the empty months already counted carry over: the limit is 12 in a row, restart or not", async () => {
		upstream.groups = [];
		const integration = await connectWithings(ada);
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		await db.insert(schema.jobs).values({
			kind: "import",
			status: "running",
			userId: ada.sub,
			integrationId: integration.id,
			cursor: month(10),
			emptyMonths: 10,
			imported: 0,
		});
		const { resumeJobs } = await import("../src/lib/jobs.ts");
		await resumeJobs();
		const state = await finished(ada);
		// Two more empty months make 12.
		expect(state.cursor).toBe(month(12));
		expect(upstream.requests).toHaveLength(2);
	});
});

describe("Withings paging", () => {
	test("a page that says more is followed with its offset, and every page is stored", async () => {
		upstream.pageSize = 2;
		upstream.groups = [at(1, 3), at(1, 6), at(1, 9), at(1, 12), at(1, 15)];
		const integration = await connectWithings(ada);
		const { WithingsClient } = await import("../src/lib/withings/sdk.ts");
		const stored = await new WithingsClient().syncMeasurements(
			integration,
			dayjs(`${month(1)}-01`).toDate(),
			dayjs(`${month(1)}-01`)
				.endOf("month")
				.toDate(),
		);
		expect(stored.isOk() && stored.value).toBe(5);
		expect(upstream.requests.map((r) => r.offset)).toEqual([null, 2, 4]);
		expect(await storedMonths()).toHaveLength(5);
	});

	test("a last page, with no more, ends the asking", async () => {
		upstream.pageSize = 2;
		upstream.groups = [at(1, 3), at(1, 6)];
		const integration = await connectWithings(ada);
		const { WithingsClient } = await import("../src/lib/withings/sdk.ts");
		await new WithingsClient().syncMeasurements(
			integration,
			dayjs(`${month(1)}-01`).toDate(),
			dayjs(`${month(1)}-01`)
				.endOf("month")
				.toDate(),
		);
		expect(upstream.requests).toHaveLength(1);
	});
});

/**
 * Withings answers too many token refreshes with 601 (rate limited): a
 * refresh before every request made a freshly connected account's import fail
 * at once. The stored access token is used until shortly before it expires.
 */
describe("Withings tokens", () => {
	const syncLastMonth = async (user: typeof ada) => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { eq } = await import("drizzle-orm");
		const [row] = await db
			.select()
			.from(schema.integrations)
			.where(eq(schema.integrations.userId, user.sub));
		if (!row) throw new Error("no integration");
		const { WithingsClient } = await import("../src/lib/withings/sdk.ts");
		return new WithingsClient().syncMeasurements(
			row,
			dayjs(`${month(1)}-01`).toDate(),
			dayjs(`${month(1)}-01`)
				.endOf("month")
				.toDate(),
		);
	};

	test("a valid access token is used as stored: two syncs in a row refresh nothing", async () => {
		await connectWithings(ada, dayjs().add(3, "hour").toDate());
		expect((await syncLastMonth(ada)).isOk()).toBe(true);
		expect((await syncLastMonth(ada)).isOk()).toBe(true);
		expect(upstream.refreshes).toBe(0);
		expect(upstream.bearers).toEqual(["Bearer access", "Bearer access"]);
	});

	test("a token about to expire, or of unknown expiry, is refreshed once and the new one kept", async () => {
		await connectWithings(ada, dayjs().add(1, "minute").toDate());
		await syncLastMonth(ada);
		await syncLastMonth(ada);
		expect(upstream.refreshes).toBe(1);

		await connectWithings(grace);
		await syncLastMonth(grace);
		await syncLastMonth(grace);
		expect(upstream.refreshes).toBe(2);
	});

	test("a history import refreshes at most once, not once a month", async () => {
		await connectWithings(ada);
		await request("/api/integrations/withings/import", {
			method: "POST",
			headers: await as(ada),
		});
		const state = await finished(ada);
		expect(state.status).toBe("done");
		expect(upstream.requests.length).toBeGreaterThanOrEqual(12);
		expect(upstream.refreshes).toBe(1);
	});
});

describe("one member and another's import", () => {
	test("can't be queued, seen or reached by someone else", async () => {
		upstream.groups = [at(2, 10)];
		await connectWithings(ada);

		// Grace has no Withings: Ada's isn't hers to queue.
		const refused = await request("/api/integrations/withings/import", {
			method: "POST",
			headers: await as(grace),
		});
		expect(refused.status).toBe(404);
		expect(await importOf(grace)).toBeUndefined();

		const queued = await request("/api/integrations/withings/import", {
			method: "POST",
			headers: await as(ada),
		});
		expect(queued.status).toBe(202);
		await finished(ada);

		// Ada's import is done and holds data; Grace sees none of it, and her
		// own integration's import is her own.
		expect(
			await (
				await request("/api/integrations", { headers: await as(grace) })
			).json(),
		).toEqual([]);
		upstream.groups = [];
		await connectWithings(grace);
		const own = await request("/api/integrations/withings/import", {
			method: "POST",
			headers: await as(grace),
		});
		expect(own.status).toBe(202);
		const hers = await finished(grace);
		expect(hers.imported).toBe(0);
		expect((await importOf(ada))?.imported).toBe(1);
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const jobs = await db.select().from(schema.jobs);
		expect(jobs.map((j) => j.userId).sort()).toEqual([ada.sub, grace.sub]);
	});

	test("the state carries no more than where the import is", async () => {
		await connectWithings(ada);
		await request("/api/integrations/withings/import", {
			method: "POST",
			headers: await as(ada),
		});
		const state = await finished(ada);
		expect(Object.keys(state).sort()).toEqual([
			"cursor",
			"error",
			"finishedAt",
			"imported",
			"status",
		]);
	});

	test("WHOOP is imported from an export, so it has no import to queue", async () => {
		const res = await request("/api/integrations/whoop/import", {
			method: "POST",
			headers: await as(ada),
		});
		expect(res.status).toBe(400);
		const unknown = await request("/api/integrations/fitbit/import", {
			method: "POST",
			headers: await as(ada),
		});
		expect(unknown.status).toBe(400);
	});

	test("signed out, nothing is queued", async () => {
		const res = await request("/api/integrations/withings/import", {
			method: "POST",
			headers: { Origin: ORIGIN },
		});
		expect(res.status).toBe(401);
	});
});
