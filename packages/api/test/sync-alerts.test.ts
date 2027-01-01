/**
 * Sync failures: what a member is told about their own sync, and when. A
 * failure has to be told apart (reconnect, or wait), must never carry
 * upstream text, is notified once it has lasted and once it is over, and
 * stays the member's own, as does the ntfy topic. Withings, the Garmin
 * service and ntfy are local servers standing in.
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
import { startNtfyFake } from "../../e2e/ntfy-fake.ts";
import { fakeIdp } from "./fake-idp.ts";

const ORIGIN = "https://tillia.test";
const client = { id: "tillia", secret: "tillia-test-secret-tillia-test" };
const ada = { sub: "ada", email: "ada@example.com", name: "Ada" };
const grace = { sub: "grace", email: "grace@example.com", name: "Grace" };
/** Text only Withings would send: it must show up nowhere. */
const UPSTREAM = "Invalid Params: invalid refresh_token zz-upstream";

let dir: string;
let idp: Awaited<ReturnType<typeof fakeIdp>>;
let app: typeof import("../src/app.ts").app;
let db: typeof import("../src/db/index.ts").db;
let schema: typeof import("../src/db/schema.ts");
let status: typeof import("../src/lib/sync-status.ts");

/** What Withings' token endpoint answers: a status, an HTTP status, or success. */
let withingsAnswer: { status?: number; error?: string; http?: number } = {};
const withings = Bun.serve({
	port: 0,
	fetch(req) {
		const { http, ...failing } = withingsAnswer;
		if (http) return new Response(UPSTREAM, { status: http });
		if (failing.status) return Response.json({ ...failing, body: {} });
		if (new URL(req.url).pathname === "/v2/oauth2")
			return Response.json({
				status: 0,
				body: {
					userid: 1,
					access_token: "a",
					refresh_token: "r",
					scope: "user.metrics",
					expires_in: 10800,
				},
			});
		return Response.json({
			status: 0,
			body: { updatetime: 0, timezone: "UTC", measuregrps: [] },
		});
	},
});

/** The Garmin service: a status per path it should fail, and what was asked. */
let garminFails: Record<string, number> = {};
let asked: string[] = [];
const garmin = Bun.serve({
	port: 0,
	fetch(req) {
		const url = new URL(req.url);
		const path = url.pathname;
		if (path === "/update-credentials")
			return Response.json({ status: "success" });
		asked.push(path);
		const failing = garminFails[path];
		if (failing) return Response.json({ error: UPSTREAM }, { status: failing });
		if (path === "/activities/range") return Response.json([]);
		if (path === "/stress") return Response.json({ avgStressLevel: 21 });
		// No data: null, as the service answers.
		return Response.json(null);
	},
});

const ntfy = startNtfyFake();
/** An ntfy that refuses, to check a lost message is sent again. */
let ntfyDown = false;
const ntfyFront = Bun.serve({
	port: 0,
	fetch: (req) =>
		ntfyDown
			? new Response(UPSTREAM, { status: 403 })
			: fetch(new Request(ntfy.url, req)),
});

const logged: string[] = [];
for (const method of ["log", "error"] as const)
	spyOn(console, method).mockImplementation((...args: unknown[]) => {
		logged.push(args.map(String).join(" "));
	});

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "tillia-sync-alerts-test-"));
	idp = await fakeIdp(client);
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
		WITHINGS_API_URL: withings.url.origin,
		GARMIN_ADMIN_KEY: "garmin-admin",
		GARMIN_API_URL: garmin.url.origin,
		TILLIA_NTFY_URL: ntfyFront.url.origin,
		AI_BASE_URL: "",
	});
	({ app } = await import("../src/app.ts"));
	({ db } = await import("../src/db/index.ts"));
	schema = await import("../src/db/schema.ts");
	status = await import("../src/lib/sync-status.ts");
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
	garmin.stop(true);
	ntfyFront.stop(true);
	ntfy.server.stop(true);
	idp.stop();
	await rm(dir, { recursive: true, force: true });
});

beforeEach(async () => {
	await db.delete(schema.integrations);
	await db.delete(schema.observations);
	await db.update(schema.users).set({ ntfyTopic: null, locale: null });
	withingsAnswer = {};
	garminFails = {};
	asked = [];
	ntfyDown = false;
	ntfy.messages.length = 0;
	logged.length = 0;
});

const request = async (
	user: typeof ada,
	path: string,
	method = "GET",
	body?: unknown,
	headers?: Record<string, string>,
) =>
	app.request(new URL(path, ORIGIN), {
		method,
		headers: {
			Authorization: `Bearer ${await idp.accessToken(user, ORIGIN)}`,
			Origin: ORIGIN,
			"Content-Type": "application/json",
			...headers,
		},
		...(body !== undefined && { body: JSON.stringify(body) }),
	});

async function connect(user: typeof ada, vendor: "withings" | "garmin") {
	const { encrypt } = await import("../src/utils/crypto.ts");
	const [row] = await db
		.insert(schema.integrations)
		.values({
			vendor,
			userId: user.sub,
			...(vendor === "withings"
				? { refreshToken: encrypt("refresh") }
				: {
						garminEmail: encrypt("g@example.com"),
						garminPassword: encrypt("pw"),
					}),
		})
		.returning();
	if (!row) throw new Error("no integration");
	return row;
}

type Listed = {
	vendor: string;
	lastSyncedAt: string | null;
	lastDataAt: string | null;
	sync: {
		status: string;
		failingSince: string | null;
		error: { kind: string; message: string } | null;
	};
};

async function listed(user: typeof ada) {
	const res = await request(user, "/api/integrations");
	const text = await res.text();
	return { text, rows: JSON.parse(text) as Listed[] };
}

const sync = async (user: typeof ada) =>
	(
		(await (await request(user, "/api/cron/sync", "POST")).json()) as {
			results: { source: string; status: string; error?: string }[];
		}
	).results;

const rowOf = async (id: string) => {
	const [row] = await db
		.select()
		.from(schema.integrations)
		.where(eq(schema.integrations.id, id));
	if (!row) throw new Error("no integration");
	return row;
};

describe("a failed sync is recorded as what the member can do about it", () => {
	for (const [what, answer, code, kind] of [
		["status 401", { status: 401 }, "sign_in", "reconnect"],
		[
			"503 invalid refresh_token",
			{ status: 503, error: UPSTREAM },
			"sign_in",
			"reconnect",
		],
		// The owner's client secret: reconnecting wouldn't help the member.
		[
			"503 invalid client secret",
			{ status: 503, error: "Invalid Params: invalid client id/secret" },
			"unavailable",
			"temporary",
		],
		["status 601", { status: 601 }, "rate_limited", "temporary"],
		["HTTP 500", { http: 500 }, "unavailable", "temporary"],
	] as const) {
		test(`Withings ${what}: ${kind}`, async () => {
			const { id } = await connect(ada, "withings");
			await sync(ada);
			const worked = (await listed(ada)).rows[0]?.lastSyncedAt;
			expect(worked).not.toBeNull();
			await Bun.sleep(1100);

			// An expired access token: the failure comes from the refresh.
			await db
				.update(schema.integrations)
				.set({ expiresAt: new Date() })
				.where(eq(schema.integrations.id, id));
			withingsAnswer = answer;
			const [result] = await sync(ada);
			expect(result).toMatchObject({ source: "withings", status: "error" });

			const { rows, text } = await listed(ada);
			expect(rows[0]?.sync).toMatchObject({
				status: "failing",
				error: { kind, message: result?.error },
			});
			// A failed sync is not a sync.
			expect(rows[0]?.lastSyncedAt).toBe(worked as string);
			const row = await rowOf(id);
			expect(row.syncError).toBe(code);
			for (const where of [text, JSON.stringify(row), JSON.stringify(result)])
				expect(where).not.toContain("zz-upstream");

			withingsAnswer = {};
			await sync(ada);
			const after = (await listed(ada)).rows[0];
			expect(after?.sync).toMatchObject({
				status: "ok",
				error: null,
				failingSince: null,
			});
		});
	}

	test("never synced is pending, and a removed refresh token means reconnect", async () => {
		const { id } = await connect(ada, "withings");
		expect((await listed(ada)).rows[0]).toMatchObject({
			lastSyncedAt: null,
			lastDataAt: null,
			sync: { status: "pending" },
		});
		await db
			.update(schema.integrations)
			.set({ refreshToken: null })
			.where(eq(schema.integrations.id, id));
		await sync(ada);
		expect((await rowOf(id)).syncError).toBe("sign_in");
	});

	test("Garmin limiting requests stops the asking and keeps nothing hidden", async () => {
		const { id } = await connect(ada, "garmin");
		garminFails = { "/sleep": 429 };
		await sync(ada);
		// One refusal, and not another request to a limited account.
		expect(asked).toEqual(["/sleep"]);
		expect((await rowOf(id)).syncError).toBe("rate_limited");
	});

	test("one Garmin read failing is incomplete, with the rest stored", async () => {
		const { id } = await connect(ada, "garmin");
		garminFails = { "/sleep": 502 };
		await sync(ada);
		// A failed sleep call still asks for that day's heart rate.
		expect(asked).toContain("/hr");
		expect(asked).toContain("/activities/range");
		expect((await rowOf(id)).syncError).toBe("incomplete");
		const stored = await db.select().from(schema.observations);
		expect(stored.map((o) => o.type)).toContain("stress_avg");
	});
});

describe("alerts", () => {
	const START = dayjs("2026-12-01T08:00:00Z");
	const at = (hours: number) => START.add(hours * 60, "minute").toDate();
	const down = { code: "unavailable", detail: "d" } as const;

	async function subscribed(user = ada) {
		const row = await connect(user, "garmin");
		const res = await request(user, "/api/notifications/ntfy", "PUT", {
			topic: `${user.sub}-topic`,
		});
		expect(res.status).toBe(200);
		return row;
	}

	test("nothing before 24 hours, one message after, one on recovery", async () => {
		const row = await subscribed();
		await status.recordSync(row, down, at(0));
		await status.recordSync(row, down, at(1));
		await status.recordSync(row, down, at(23.9));
		expect(ntfy.messages).toEqual([]);
		await status.recordSync(row, down, at(24));
		await status.recordSync(row, down, at(25));
		expect(ntfy.messages).toEqual([
			{
				topic: "ada-topic",
				title: "Garmin sync is failing",
				message: status.syncErrorMessage("garmin", "unavailable"),
				click: `${ORIGIN}/settings/integrations/garmin`,
			},
		]);
		await status.recordSync(row, undefined, at(26));
		await status.recordSync(row, undefined, at(27));
		expect(ntfy.messages.slice(1).map((m) => m.title)).toEqual([
			"Garmin is syncing again",
		]);
	});

	test("Home hears of it when ntfy does, not at the first failure", async () => {
		const row = await subscribed();
		const alert = async () =>
			(JSON.parse((await listed(ada)).text) as { syncAlert: boolean }[])[0]
				?.syncAlert;
		const ago = (hours: number) => dayjs().subtract(hours, "hour").toDate();
		expect(await alert()).toBe(false);
		await status.recordSync(row, down, ago(23));
		expect(await alert()).toBe(false);
		await status.recordSync(row, undefined, ago(23));
		await status.recordSync(row, down, ago(25));
		expect(await alert()).toBe(true);
		await status.recordSync(row, undefined);
		expect(await alert()).toBe(false);
	});

	test("a dead sign-in says to reconnect", async () => {
		const row = await subscribed();
		const dead = { code: "sign_in", detail: "d" } as const;
		await status.recordSync(row, dead, at(0));
		await status.recordSync(row, dead, at(24));
		expect(ntfy.messages.map((m) => m.title)).toEqual([
			"Garmin needs reconnecting",
		]);
	});

	test("a message that couldn't be sent is sent by the next run, both ways", async () => {
		const row = await subscribed();
		await status.recordSync(row, down, at(0));
		ntfyDown = true;
		await status.recordSync(row, down, at(24));
		expect((await rowOf(row.id)).syncAlertedAt).toBeNull();
		ntfyDown = false;
		await status.recordSync(row, down, at(25));
		expect(ntfy.messages).toHaveLength(1);

		ntfyDown = true;
		await status.recordSync(row, undefined, at(26));
		ntfyDown = false;
		await status.recordSync(row, undefined, at(27));
		await status.recordSync(row, undefined, at(28));
		expect(ntfy.messages).toHaveLength(2);
		expect(logged.join("\n")).not.toContain("ada-topic");
		expect(logged.join("\n")).not.toContain("zz-upstream");
	});

	// Sent with no browser there to say a language, and two people on one
	// Tillia needn't share one.
	test("each member is told in their own language", async () => {
		const french = { "Accept-Language": "fr-FR,fr;q=0.9" };
		const hers = await subscribed(ada);
		const graces = await connect(grace, "garmin");
		// Grace never chose: the language she set her topic in is kept.
		await request(
			grace,
			"/api/notifications/ntfy",
			"PUT",
			{ topic: "grace-topic" },
			french,
		);
		for (const row of [hers, graces]) {
			await status.recordSync(row, down, at(0));
			await status.recordSync(row, down, at(24));
		}
		expect(ntfy.messages.map((m) => [m.topic, m.title])).toEqual([
			["ada-topic", "Garmin sync is failing"],
			["grace-topic", "La synchronisation de Garmin échoue"],
		]);

		// A choice outlives the browser it is read in next.
		await request(ada, "/api/me", "PATCH", { locale: "fr" });
		await request(ada, "/api/notifications/ntfy", "PUT", { topic: "ada-2" });
		await status.recordSync(hers, undefined, at(25));
		expect(ntfy.messages.at(-1)).toMatchObject({
			topic: "ada-2",
			title: "Garmin se synchronise à nouveau",
		});
		const locale = async (user: typeof ada) =>
			(
				(await (await request(user, "/api/me")).json()) as {
					locale: string | null;
				}
			).locale;
		expect(await locale(ada)).toBe("fr");
		expect(
			(await request(ada, "/api/me", "PATCH", { locale: "xx" })).status,
		).toBe(400);
		await request(grace, "/api/me", "PATCH", { locale: "en" });
		expect(await locale(ada)).toBe("fr");
	});

	test("two syncs ending at once send one message", async () => {
		const row = await subscribed();
		await status.recordSync(row, down, at(0));
		await Promise.all([
			status.recordSync(row, down, at(24)),
			status.recordSync(row, down, at(24)),
		]);
		expect(ntfy.messages).toHaveLength(1);
		await Promise.all([
			status.recordSync(row, undefined, at(25)),
			status.recordSync(row, undefined, at(25)),
		]);
		expect(ntfy.messages).toHaveLength(2);
	});
});

describe("status and topic are the member's own", () => {
	test("another member neither sees nor changes them", async () => {
		await connect(ada, "garmin");
		garminFails = { "/sleep": 401 };
		await sync(ada);
		await request(ada, "/api/notifications/ntfy", "PUT", {
			topic: " ada-secret-topic ",
		});
		const [stored] = await db
			.select({ topic: schema.users.ntfyTopic })
			.from(schema.users)
			.where(eq(schema.users.id, ada.sub));
		expect(stored?.topic).toStartWith("v1:");
		expect(stored?.topic).not.toContain("ada-secret-topic");

		expect((await listed(grace)).rows).toEqual([]);
		const answers: string[] = [(await listed(ada)).text];
		const call = async (
			user: typeof ada,
			path: string,
			method = "GET",
			body?: unknown,
		) => {
			const res = await request(user, path, method, body);
			const text = await res.text();
			answers.push(text);
			return { status: res.status, body: JSON.parse(text) as unknown };
		};
		expect((await call(grace, "/api/notifications")).body).toEqual({
			server: ntfyFront.url.origin,
			topicSet: false,
		});
		expect(
			(await call(grace, "/api/notifications/ntfy/test", "POST")).status,
		).toBe(409);
		await call(grace, "/api/notifications/ntfy", "PUT", { topic: "grace-t" });
		await call(grace, "/api/notifications/ntfy/test", "POST");
		expect(ntfy.messages.map((m) => m.topic)).toEqual(["grace-t"]);
		await call(grace, "/api/notifications/ntfy", "DELETE");
		expect((await call(ada, "/api/notifications")).body).toMatchObject({
			topicSet: true,
		});
		await call(ada, "/api/notifications/ntfy/test", "POST");
		expect(ntfy.messages.at(-1)).toEqual({
			topic: "ada-secret-topic",
			title: "Test notification",
			message: "Tillia can reach you here.",
		});
		ntfyDown = true;
		expect(
			await call(ada, "/api/notifications/ntfy/test", "POST"),
		).toMatchObject({
			status: 502,
			body: { error: "The ntfy server answered 403" },
		});
		// A refused topic isn't echoed back either.
		const bad = await call(ada, "/api/notifications/ntfy", "PUT", {
			topic: "ada-secret-topic/../x",
		});
		expect(bad.status).toBe(400);
		for (const answer of answers)
			expect(answer).not.toContain("ada-secret-topic");

		const status = async (user: typeof ada) => {
			const res = await app.request(new URL("/mcp", ORIGIN), {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Accept: "application/json, text/event-stream",
					Authorization: `Bearer ${await idp.accessToken(user, ORIGIN)}`,
				},
				body: JSON.stringify({
					jsonrpc: "2.0",
					id: 1,
					method: "tools/call",
					params: { name: "get_sync_status", arguments: {} },
				}),
			});
			return res.text();
		};
		expect(await status(ada)).toContain("reconnect");
		const theirs = await status(grace);
		expect(theirs).toContain("integrations");
		expect(theirs).not.toContain("reconnect");
	});

	test("signed-out callers get nothing", async () => {
		expect(
			(await app.request(new URL("/api/notifications", ORIGIN))).status,
		).toBe(401);
	});
});
