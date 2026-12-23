/**
 * Connections: removing, reconnecting and finishing a connection. What must
 * hold: a removed integration or member leaves nothing behind (rows or saved
 * Garmin sessions), and never takes another member's; a reconnect keeps the
 * data and changes nothing when it fails; a Withings connection is finished
 * only by the member who started it; its secrets stay out of URLs and logs.
 * Garmin and Withings are local servers standing in for the real ones.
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
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import dayjs from "dayjs";
import { eq, getTableColumns, is } from "drizzle-orm";
import { SQLiteTable } from "drizzle-orm/sqlite-core";
import { fakeIdp } from "./fake-idp.ts";

const ORIGIN = "https://tillia.test";
const client = { id: "tillia", secret: "tillia-test-secret-tillia-test" };
type Member = { sub: string; email: string; name: string };
const ada = { sub: "ada", email: "Ada@Example.com", name: "Ada King" };
const grace = { sub: "grace", email: "grace@example.com", name: "Grace H" };

// Installed before the app is imported: everything printed is kept.
const printed: unknown[] = [];
for (const method of ["log", "error", "warn", "info"] as const)
	spyOn(console, method).mockImplementation((...args: unknown[]) => {
		printed.push(...args);
	});

let dir: string;
let idp: Awaited<ReturnType<typeof fakeIdp>>;
let app: typeof import("../src/app.ts").app;
let db: typeof import("../src/db/index.ts").db;
let schema: typeof import("../src/db/schema.ts");
let crypto_: typeof import("../src/utils/crypto.ts");

/** The stand-in Garmin service: what it was asked, and how it answers. */
const garmin = {
	requests: [] as {
		method: string;
		path: string;
		account: string | null;
		body: Record<string, unknown>;
	}[],
	signIn: 200,
	/** Answers data endpoints; by default there is no data to import. */
	data: undefined as
		| ((path: string) => Promise<Response | undefined>)
		| undefined,
};
/** The stand-in Withings: whose account it is, and the token requests. */
const withings = {
	userid: 42,
	tokenRequests: [] as {
		method: string;
		search: string;
		form: URLSearchParams;
	}[],
};
let garminServer: Bun.Server<undefined>;
let withingsServer: Bun.Server<undefined>;

const startGarmin = () =>
	Bun.serve({
		port: 0,
		async fetch(req) {
			const path = new URL(req.url).pathname;
			const body = (await req.json().catch(() => ({}))) as Record<
				string,
				unknown
			>;
			const account = body.account ?? req.headers.get("X-Garmin-Account");
			garmin.requests.push({
				method: req.method,
				path,
				account: typeof account === "string" ? account : null,
				body,
			});
			if (path === "/account") return Response.json({ status: "deleted" });
			if (path === "/update-credentials")
				return garmin.signIn === 200
					? Response.json({ status: "success" })
					: Response.json({ error: "no" }, { status: garmin.signIn });
			return (await garmin.data?.(path)) ?? new Response("{}", { status: 503 });
		},
	});

const startWithings = (port = 0) =>
	Bun.serve({
		port,
		async fetch(req) {
			const url = new URL(req.url);
			if (url.pathname === "/v2/oauth2") {
				withings.tokenRequests.push({
					method: req.method,
					search: url.search,
					form: new URLSearchParams(await req.text()),
				});
				return Response.json({
					status: 0,
					body: {
						userid: withings.userid,
						access_token: "new-access",
						refresh_token: "new-refresh",
						scope: "user.metrics",
						expires_in: 10800,
					},
				});
			}
			return Response.json({
				status: 0,
				body: { updatetime: 0, timezone: "UTC", measuregrps: [] },
			});
		},
	});

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "tillia-connections-test-"));
	idp = await fakeIdp(client);
	garminServer = startGarmin();
	withingsServer = startWithings();
	Object.assign(Bun.env, {
		DB_FILE_NAME: join(dir, "sqlite.db"),
		ORIGIN,
		TILLIA_OIDC_ISSUER: idp.issuer,
		TILLIA_OIDC_CLIENT_ID: client.id,
		TILLIA_OIDC_CLIENT_SECRET: client.secret,
		ENCRYPTION_KEY:
			"3f9a1c0e7b2d4f6a8c1e3b5d7f9a2c4e6b8d0f1a3c5e7b9d2f4a6c8e0b1d3f5a",
		WITHINGS_CLIENT_ID: "withings-client",
		WITHINGS_CLIENT_SECRET: "SECRET-CLIENT",
		WITHINGS_API_URL: `http://127.0.0.1:${withingsServer.port}`,
		GARMIN_ADMIN_KEY: "garmin-admin",
		GARMIN_API_URL: garminServer.url.origin,
		AI_BASE_URL: "",
	});
	({ app } = await import("../src/app.ts"));
	({ db } = await import("../src/db/index.ts"));
	schema = await import("../src/db/schema.ts");
	crypto_ = await import("../src/utils/crypto.ts");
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
	garminServer.stop(true);
	withingsServer.stop(true);
	idp.stop();
	await rm(dir, { recursive: true, force: true });
});

beforeEach(async () => {
	for (const table of [
		schema.integrations,
		schema.jobs,
		schema.observations,
		schema.activityDetails,
		schema.activities,
		schema.sleepNights,
	])
		await db.delete(table);
	await rm(join(dir, "garmin"), { recursive: true, force: true });
	Object.assign(garmin, { requests: [], signIn: 200, data: undefined });
	Object.assign(withings, { userid: 42, tokenRequests: [] });
	printed.length = 0;
});

const request = (path: string, init?: RequestInit) =>
	app.request(new URL(path, ORIGIN), init);

const as = async (user: Member) => ({
	Authorization: `Bearer ${await idp.accessToken(user, ORIGIN)}`,
	Origin: ORIGIN,
	"Content-Type": "application/json",
});

const cookieFrom = (res: Response, name: string) =>
	res.headers
		.getSetCookie()
		.find((c) => c.startsWith(`${name}=`))
		?.split(";")[0] ?? "";

/** Signs `user` in through the provider, as a browser would; the session cookie. */
async function session(user: Member) {
	idp.user = user;
	const start = await request("/auth/login");
	const atProvider = await fetch(start.headers.get("location") ?? "", {
		redirect: "manual",
	});
	const back = new URL(atProvider.headers.get("location") ?? "");
	const done = await request(back.pathname + back.search, {
		headers: { cookie: cookieFrom(start, "__Host-tillia_oidc") },
	});
	return cookieFrom(done, "__Host-tillia_session");
}

const accounts = () => join(dir, "garmin", "accounts");
const files = async () => (await readdir(accounts())).sort();
const filesOf = (id: string) => [id, `${id}.email`, `${id}.old`];
async function saveSession(id: string) {
	await mkdir(accounts(), { recursive: true });
	await Bun.write(join(accounts(), id, "garmin_tokens.json"), "{}");
	await Bun.write(join(accounts(), `${id}.old`, "garmin_tokens.json"), "{}");
	await Bun.write(join(accounts(), `${id}.email`), "hash");
}

const NEWEST = "2026-03-17";

async function addActivity(userId: string, integrationId: string, n: string) {
	const [activity] = await db
		.insert(schema.activities)
		.values({
			garminActivityId: n,
			typeKey: "running",
			startTimeLocal: new Date(),
			startTimeGmt: new Date(),
			userId,
			integrationId,
		})
		.returning();
	await db
		.insert(schema.activityDetails)
		.values({ activityId: activity?.id ?? "" });
}

/** An integration with something in every table it can fill. */
async function connected(user: Member, vendor: "garmin" | "withings") {
	const [row] = await db
		.insert(schema.integrations)
		.values({
			vendor,
			userId: user.sub,
			createdAt: new Date("2025-01-02T03:04:05Z"),
			...(vendor === "garmin"
				? {
						garminEmail: crypto_.encrypt("old@example.com"),
						garminPassword: crypto_.encrypt("old-password"),
					}
				: {
						accessToken: crypto_.encrypt("old-access"),
						refreshToken: crypto_.encrypt("SECRET-REFRESH"),
						externalUserId: "42",
					}),
		})
		.returning();
	if (!row) throw new Error("no integration");
	const owned = { userId: user.sub, integrationId: row.id };
	for (const day of ["2026-01-05", NEWEST])
		await db.insert(schema.observations).values({
			source: vendor,
			type: "weight",
			label: "Weight",
			value: 70,
			observedAt: dayjs(`${day}T12:00`).toDate(),
			...owned,
		});
	await db
		.insert(schema.jobs)
		.values({ kind: "import", status: "done", ...owned });
	if (vendor === "garmin") {
		await db.insert(schema.sleepNights).values({
			date: NEWEST,
			startGmt: new Date(),
			endGmt: new Date(),
			localOffsetMs: 0,
			stages: [],
			...owned,
		});
		await addActivity(user.sub, row.id, "1");
		await saveSession(row.id);
	}
	return row;
}

/** How many rows `userId` has in each table an integration fills. */
async function rowsOf(userId: string) {
	const count = async (
		table: typeof schema.jobs | typeof schema.integrations,
	) => (await db.select().from(table).where(eq(table.userId, userId))).length;
	const details = await db
		.select()
		.from(schema.activityDetails)
		.innerJoin(
			schema.activities,
			eq(schema.activities.id, schema.activityDetails.activityId),
		)
		.where(eq(schema.activities.userId, userId));
	const n = async (
		table:
			| typeof schema.observations
			| typeof schema.sleepNights
			| typeof schema.activities,
	) => (await db.select().from(table).where(eq(table.userId, userId))).length;
	return {
		integrations: await count(schema.integrations),
		observations: await n(schema.observations),
		sleepNights: await n(schema.sleepNights),
		activities: await n(schema.activities),
		activityDetails: details.length,
		jobs: await count(schema.jobs),
	};
}
const NOTHING = {
	integrations: 0,
	observations: 0,
	sleepNights: 0,
	activities: 0,
	activityDetails: 0,
	jobs: 0,
};
/** Details whose activity is gone don't show in a join. */
const allDetails = async () =>
	(await db.select().from(schema.activityDetails)).length;

const integrationRow = async (id: string) =>
	(
		await db
			.select()
			.from(schema.integrations)
			.where(eq(schema.integrations.id, id))
	)[0];
const jobsOf = (integrationId: string) =>
	db
		.select()
		.from(schema.jobs)
		.where(eq(schema.jobs.integrationId, integrationId));

/** Waits for the background worker to be done with everything queued. */
async function settled() {
	for (let i = 0; i < 500; i++) {
		const jobs = await db.select().from(schema.jobs);
		if (!jobs.some((j) => j.status === "queued" || j.status === "running"))
			return;
		await Bun.sleep(10);
	}
	throw new Error("the imports never finished");
}

const remove = async (user: Member, path: string) =>
	request(path, { method: "DELETE", headers: await as(user) });

describe("removing an integration", () => {
	// Without the fix, activities, their details, jobs and the Garmin session
	// stayed, and the service was never told.
	test("takes everything it brought in and the saved session, and nobody else's", async () => {
		const mine = await connected(ada, "garmin");
		await connected(grace, "garmin");
		// Left under an integration removed by an older version.
		await addActivity(ada.sub, "long-gone", "2");
		const theirs = await rowsOf(grace.sub);
		const all = await files();

		// Another member can't remove it, by id.
		expect((await remove(grace, `/api/integrations/${mine.id}`)).status).toBe(
			404,
		);
		expect((await rowsOf(ada.sub)).activities).toBe(2);
		expect(await files()).toEqual(all);

		expect((await remove(ada, `/api/integrations/${mine.id}`)).status).toBe(
			200,
		);
		expect(await rowsOf(ada.sub)).toEqual(NOTHING);
		expect(await rowsOf(grace.sub)).toEqual(theirs);
		expect(await allDetails()).toBe(1);
		expect(await files()).toEqual(all.filter((f) => !f.startsWith(mine.id)));
		expect(garmin.requests.filter((r) => r.method === "DELETE")).toMatchObject([
			{ path: "/account", account: mine.id },
		]);
	});

	// The files are deleted here too: the service may be down, and a removal
	// must not depend on it.
	test("works with the Garmin service down, and leaves no files", async () => {
		const mine = await connected(ada, "garmin");
		Bun.env.GARMIN_API_URL = "http://127.0.0.1:9";
		try {
			expect((await remove(ada, "/api/integrations/garmin")).status).toBe(200);
		} finally {
			Bun.env.GARMIN_API_URL = garminServer.url.origin;
		}
		expect(await rowsOf(ada.sub)).toEqual(NOTHING);
		expect(await files()).toEqual([]);
		expect(await integrationRow(mine.id)).toBeUndefined();
	});

	// Disconnect used to delete the row and leave all of its data.
	test("/garmin/disconnect removes the same", async () => {
		const mine = await connected(ada, "garmin");
		const other = await connected(grace, "garmin");
		const theirs = await rowsOf(grace.sub);
		expect((await remove(ada, "/api/garmin/disconnect")).status).toBe(200);
		expect(await rowsOf(ada.sub)).toEqual(NOTHING);
		expect(await rowsOf(grace.sub)).toEqual(theirs);
		expect(await files()).toEqual(filesOf(other.id).sort());
		expect(garmin.requests.filter((r) => r.method === "DELETE")).toMatchObject([
			{ account: mine.id },
		]);
	});

	// A sync holds the row it started with and keeps writing under it.
	test("while its sync is running leaves nothing behind", async () => {
		const { syncIntegration } = await import("../src/lib/sync.ts");
		const mine = await connected(ada, "garmin");
		let removed: number | undefined;
		garmin.data = async (path) => {
			if (path === "/stress") {
				removed ??= (await remove(ada, `/api/integrations/${mine.id}`)).status;
				return Response.json({ avgStressLevel: 20 });
			}
			if (path === "/activities/range")
				return Response.json([
					{
						activity_id: 9,
						type_key: "running",
						start_time_local: "2026-03-18 07:00:00",
						start_time_gmt: "2026-03-18 06:00:00",
					},
				]);
			return undefined;
		};
		const result = await syncIntegration(mine, new Date());
		expect(removed).toBe(200);
		expect(result).toEqual({
			failure: {
				code: "unexpected",
				detail: "The integration was disconnected",
			},
		});
		expect(await rowsOf(ada.sub)).toEqual(NOTHING);
		expect(await allDetails()).toBe(0);
		expect(await files()).toEqual([]);

		// Nor is Garmin asked about it afterwards.
		garmin.requests = [];
		expect(await syncIntegration(mine, new Date())).toEqual(result);
		expect(garmin.requests).toEqual([]);
	});

	// Opening an activity fetches its GPS route from Garmin, which takes a
	// while; stored after the removal, nothing would ever delete it.
	test("while an activity's details are loading stores no route", async () => {
		const { GarminClient } = await import("../src/lib/garmin/sdk.ts");
		const mine = await connected(ada, "garmin");
		await db.delete(schema.activityDetails);
		const [activity] = await db.select().from(schema.activities);
		if (!activity) throw new Error("no activity");
		garmin.data = async (path) => {
			if (!path.endsWith("/details")) return undefined;
			await remove(ada, `/api/integrations/${mine.id}`);
			return Response.json({
				activity_id: 1,
				point_count: 1,
				series: { timestamp: [1] },
				route: [{ lat: 1, lon: 1, alt: null }],
			});
		};
		const result = await new GarminClient().fetchActivityDetails(activity);
		expect(result.isErr()).toBe(true);
		expect(await allDetails()).toBe(0);
	});

	// Older versions deleted the row and kept the tokens.
	test("sessions no integration owns are forgotten at boot", async () => {
		const { forgetOrphanedAccounts } = await import(
			"../src/lib/garmin/accounts.ts"
		);
		const mine = await connected(ada, "garmin");
		await saveSession("orphan");
		await forgetOrphanedAccounts();
		expect(await files()).toEqual(filesOf(mine.id).sort());
	});
});

const connectGarmin = async (body: Record<string, string> = {}) =>
	request("/api/garmin/connect", {
		method: "POST",
		headers: await as(ada),
		body: JSON.stringify({
			email: "new@example.com",
			password: "new-password",
			...body,
		}),
	});

describe("reconnecting Garmin", () => {
	// It used to be refused, so a changed password meant removing everything.
	test("keeps the row and the data, stores the new credentials and imports the gap", async () => {
		const mine = await connected(ada, "garmin");
		await connected(grace, "garmin");
		const theirs = await db
			.select()
			.from(schema.integrations)
			.where(eq(schema.integrations.userId, grace.sub));
		const before = await rowsOf(ada.sub);

		const res = await connectGarmin();
		expect(res.status).toBe(200);
		await settled();
		const row = await integrationRow(mine.id);
		expect(row?.createdAt).toEqual(mine.createdAt);
		expect(row?.garminEmail).toStartWith("v1:");
		expect(crypto_.decrypt(row?.garminEmail ?? "")).toBe("new@example.com");
		expect(crypto_.decrypt(row?.garminPassword ?? "")).toBe("new-password");
		// Without `fresh` the service would answer from its old session and
		// never try the new password.
		expect(garmin.requests[0]).toMatchObject({
			path: "/update-credentials",
			account: mine.id,
			body: { password: "new-password", fresh: true },
		});
		expect(await rowsOf(ada.sub)).toEqual({
			...before,
			jobs: before.jobs + 1,
		});
		expect((await jobsOf(mine.id)).map((j) => j.startDate).sort()).toEqual(
			[NEWEST, null].sort(),
		);
		expect(
			await db
				.select()
				.from(schema.integrations)
				.where(eq(schema.integrations.userId, grace.sub)),
		).toEqual(theirs);
	});

	// A failed sign-in used to have only one answer, and a failed reconnect
	// must not cost the working connection.
	test.each([
		// Never a 401, which would sign the member out of the web app.
		[401, 422],
		[429, 502],
		[502, 502],
	])(
		"a sign-in answered %i is a %i and changes nothing",
		async (answer, status) => {
			const mine = await connected(ada, "garmin");
			const before = await rowsOf(ada.sub);
			garmin.signIn = answer;
			expect((await connectGarmin()).status).toBe(status);
			expect(await integrationRow(mine.id)).toEqual(mine);
			expect(await rowsOf(ada.sub)).toEqual(before);
			expect(await files()).toEqual(filesOf(mine.id).sort());
		},
	);

	// A refused first connect removes only what it made, not data already there.
	test("a refused first connect leaves earlier data alone", async () => {
		await addActivity(ada.sub, "long-gone", "2");
		garmin.signIn = 401;
		expect((await connectGarmin()).status).toBe(422);
		expect(await rowsOf(ada.sub)).toEqual({
			...NOTHING,
			activities: 1,
			activityDetails: 1,
		});
	});

	// A walk that failed half way has to be walked again, not just the gap.
	test("after a failed import the catch-up walks as that one did", async () => {
		const { enqueueCatchUp } = await import("../src/lib/jobs.ts");
		const mine = await connected(ada, "garmin");
		await db
			.update(schema.jobs)
			.set({ status: "failed", startDate: "2020-05-01" });
		await enqueueCatchUp(mine);
		await settled();
		expect((await jobsOf(mine.id)).map((j) => j.startDate)).toEqual([
			"2020-05-01",
			"2020-05-01",
		]);
		// One already queued is left to it.
		await db.update(schema.jobs).set({ status: "queued" });
		await enqueueCatchUp(mine, "2021-01-01");
		expect(await jobsOf(mine.id)).toHaveLength(2);
		await db.delete(schema.jobs);
	});
});

/** The state /connect gives `user`'s browser. */
async function stateFor(user: Member) {
	const res = await request("/api/withings/connect", {
		headers: await as(user),
	});
	expect(res.status).toBe(200);
	const { url } = (await res.json()) as { url: string };
	return new URL(url).searchParams.get("state") ?? "";
}

const callback = async (state: string, cookie?: string, code = "code") => {
	const res = await request(
		`/api/withings/callback?code=${code}&state=${encodeURIComponent(state)}`,
		cookie ? { headers: { cookie } } : {},
	);
	const to = new URL(res.headers.get("location") ?? "");
	return to.searchParams.get("error") ?? to.searchParams.get("success");
};

describe("Withings", () => {
	// Connect refused a second time, so a dead token meant removing the data.
	test("reconnecting keeps the row and the data, and replaces the tokens", async () => {
		const mine = await connected(ada, "withings");
		const before = await rowsOf(ada.sub);
		expect(await callback(await stateFor(ada), await session(ada))).toBe(
			"true",
		);
		await settled();
		const row = await integrationRow(mine.id);
		expect(row?.createdAt).toEqual(mine.createdAt);
		expect(crypto_.decrypt(row?.refreshToken ?? "")).toBe("new-refresh");
		expect(await rowsOf(ada.sub)).toEqual({
			...before,
			jobs: before.jobs + 1,
		});
		expect((await jobsOf(mine.id)).map((j) => j.startDate)).toContain(NEWEST);
	});

	// Two accounts' weighings would merge into one history.
	test("another Withings account is refused, with nothing changed", async () => {
		const mine = await connected(ada, "withings");
		const before = await rowsOf(ada.sub);
		withings.userid = 7;
		expect(await callback(await stateFor(ada), await session(ada))).toBe(
			"other_account",
		);
		expect(await integrationRow(mine.id)).toEqual(mine);
		expect(await rowsOf(ada.sub)).toEqual(before);
	});

	// The state alone let whoever was sent an authorization link attach their
	// Withings account, and data, to the member who made it.
	test("only the member who started the connection can finish it", async () => {
		const state = await stateFor(ada);
		expect(await callback(state)).toBe("wrong_member");
		expect(await callback(state, await session(grace))).toBe("wrong_member");
		expect(withings.tokenRequests).toEqual([]);
		expect(await db.select().from(schema.integrations)).toEqual([]);

		expect(await callback(state, await session(ada))).toBe("true");
		await settled();
		expect(await db.select().from(schema.integrations)).toMatchObject([
			{ vendor: "withings", userId: ada.sub },
		]);
		expect(await db.select().from(schema.jobs)).toHaveLength(1);
	});

	// They were query parameters, which proxies and server logs keep.
	test("secrets are POSTed in the form, never in a URL", async () => {
		const { syncIntegration } = await import("../src/lib/sync.ts");
		await callback(await stateFor(ada), await session(ada), "SECRET-CODE");
		await settled();
		// An expired access token, so the sync refreshes it.
		await db.update(schema.integrations).set({ expiresAt: new Date() });
		const [row] = await db.select().from(schema.integrations);
		if (!row) throw new Error("not connected");
		await syncIntegration(row, new Date());
		const grants = withings.tokenRequests.map((r) => r.form.get("grant_type"));
		expect(grants).toContain("authorization_code");
		expect(grants).toContain("refresh_token");
		for (const sent of withings.tokenRequests) {
			expect(sent.method).toBe("POST");
			expect(sent.search).toBe("");
			expect(sent.form.get("client_secret")).toBe("SECRET-CLIENT");
		}
	});

	// A failed fetch's error object holds the request URL, and it was logged
	// whole; the request log also printed the callback's code.
	test("an unreachable Withings puts no secret in the log", async () => {
		const { syncIntegration } = await import("../src/lib/sync.ts");
		const mine = await connected(ada, "withings");
		const state = await stateFor(ada);
		const cookie = await session(ada);
		const { port } = withingsServer;
		withingsServer.stop(true);
		try {
			expect(await callback(state, cookie, "SECRET-CODE")).toBe(
				"internal_error",
			);
			expect((await syncIntegration(mine, new Date())).failure).toBeDefined();
		} finally {
			withingsServer = startWithings(port);
		}
		const log = printed
			.map((arg) => Bun.inspect(arg, { depth: 10 }))
			.join("\n");
		expect(log).toContain("Withings code exchange failed");
		expect(log).toContain("Withings token refresh failed");
		for (const secret of ["SECRET-CLIENT", "SECRET-REFRESH", "SECRET-CODE"])
			expect(log).not.toContain(secret);
	});
});

// The hourly run is up to an hour away: until it ran, the member would still
// be told to reconnect, having just done it.
describe("a failure recorded before a reconnect", () => {
	const fail = (id: string) =>
		db
			.update(schema.integrations)
			.set({
				lastSyncAttemptAt: new Date(),
				syncError: "sign_in",
				syncFailingSince: dayjs().subtract(2, "day").toDate(),
				syncAlertedAt: new Date(),
			})
			.where(eq(schema.integrations.id, id));
	const statusOf = async (user: Member) => {
		const res = await request("/api/integrations", { headers: await as(user) });
		const [row] = (await res.json()) as {
			sync: { status: string };
			syncAlert: boolean;
		}[];
		return [row?.sync.status, row?.syncAlert];
	};
	const reconnect = {
		garmin: async () => void (await connectGarmin()),
		withings: async () =>
			void (await callback(await stateFor(ada), await session(ada))),
	};

	for (const vendor of ["garmin", "withings"] as const)
		test(`${vendor}: is cleared by it, for that member only`, async () => {
			const mine = await connected(ada, vendor);
			const theirs = await connected(grace, vendor);
			await fail(mine.id);
			await fail(theirs.id);
			expect(await statusOf(ada)).toEqual(["failing", true]);

			await reconnect[vendor]();
			await settled();
			expect(await statusOf(ada)).toEqual(["pending", false]);
			// Or a new failure would never be told: this one already was.
			expect((await integrationRow(mine.id))?.syncAlertedAt).toBeNull();
			expect(await statusOf(grace)).toEqual(["failing", true]);
		});

	test("stays when Garmin refuses the new sign-in", async () => {
		const mine = await connected(ada, "garmin");
		await fail(mine.id);
		garmin.signIn = 401;
		await connectGarmin();
		expect(await statusOf(ada)).toEqual(["failing", true]);
	});
});

describe("removing a member", () => {
	// Jobs, invites and Garmin sessions outlived the member. The tables come
	// from the schema, so a new one with a user_id fails here until handled.
	test("leaves no row, invite or saved session of theirs, and the rest intact", async () => {
		const { removeMember } = await import("../src/auth/local.ts");
		const owned = Object.values(schema).flatMap((value) => {
			if (!is(value, SQLiteTable)) return [];
			const table: SQLiteTable = value;
			const { userId } = getTableColumns(table);
			return userId ? [{ table, userId }] : [];
		});
		const counts = (id: string) =>
			Promise.all(
				owned.map(
					async ({ table, userId }) =>
						(await db.select().from(table).where(eq(userId, id))).length,
				),
			);

		const later = new Date(Date.now() + 3_600_000);
		const kept: string[] = [];
		for (const user of [ada, grace]) {
			const userId = user.sub;
			const row = await connected(user, "garmin");
			if (user === grace) kept.push(...filesOf(row.id));
			await db.insert(schema.cycleDays).values({ userId, date: NEWEST });
			await db.insert(schema.featureFlags).values({
				userId,
				flag: "new-design",
				enabled: true,
				updatedAt: new Date(),
			});
			await db.insert(schema.documents).values({
				userId,
				filename: "a.pdf",
				mime: "application/pdf",
				size: 1,
				sha256: userId,
				filePath: `documents/${userId}/a.pdf`,
				status: "done",
			});
			await db.insert(schema.labResults).values({
				userId,
				documentId: "d",
				label: "Iron",
				value: 1,
				confidence: 1,
				status: "pending",
			});
			await db.insert(schema.sessions).values({
				id: `session-${userId}`,
				userId,
				createdAt: new Date(),
				expiresAt: later,
			});
			const grant = {
				userId,
				clientId: "c",
				scope: "",
				resource: ORIGIN,
				expiresAt: later,
			};
			await db.insert(schema.oauthCodes).values({
				...grant,
				id: `code-${userId}`,
				redirectUri: ORIGIN,
				codeChallenge: "x",
			});
			await db
				.insert(schema.oauthTokens)
				.values({ ...grant, id: `token-${userId}`, kind: "access" });
			await db.insert(schema.invites).values({
				id: `invite-${userId}`,
				email: user.email.toLowerCase(),
				createdAt: new Date(),
				expiresAt: later,
			});
		}
		// Every such table holds something of theirs, or this proves nothing.
		for (const n of await counts(ada.sub)) expect(n).toBeGreaterThan(0);
		const theirs = await counts(grace.sub);

		expect(await removeMember(ada.sub)).toBe(true);
		expect(await counts(ada.sub)).toEqual(owned.map(() => 0));
		expect(await counts(grace.sub)).toEqual(theirs);
		expect(await allDetails()).toBe(1);
		expect(
			(await db.select().from(schema.invites)).map((i) => i.email),
		).toEqual([grace.email]);
		expect(await files()).toEqual(kept.sort());
	});
});
