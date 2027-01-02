/**
 * The server as its callers see it, signing in through an OpenID Connect
 * provider (OIDC mode, test/fake-idp.ts): MCP clients, the periodic sync,
 * Withings' OAuth redirect, the provider's bearer tokens, and the web app
 * served with the caching the PWA relies on. Local mode runs as a real
 * server in local-auth.test.ts.
 */
import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pkg from "../../../package.json";
import { fakeIdp } from "./fake-idp.ts";
import {
	authorizeQuery,
	mcp,
	REDIRECT,
	register,
	signInMcpClient,
	tokenRequest,
} from "./oauth-flow.ts";
import { whoopFiles, whoopZip, zip } from "./whoop-fixture.ts";

const ORIGIN = "https://tillia.test";
const client = { id: "tillia", secret: "tillia-test-secret-tillia-test" };
const MCP_KEY = "mcp-static-key";
const MEMBER_KEY = "tillia_sk_member";
const member = { sub: "member1", email: "ada@example.com", name: "Ada King" };

let dir: string;
let fake: Awaited<ReturnType<typeof fakeIdp>>;
let app: typeof import("../src/app.ts").app;

// The logger and the refusals src/auth logs on purpose.
spyOn(console, "log").mockImplementation(() => {});
spyOn(console, "error").mockImplementation(() => {});

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "tillia-api-test-"));
	const web = join(dir, "web");
	await Bun.write(join(web, "index.html"), "<!doctype html><title>t</title>");
	await Bun.write(join(web, "assets/index-abc123.js"), "export {}");
	await Bun.write(
		join(web, "sw.js"),
		"self.addEventListener('fetch', () => {})",
	);
	await Bun.write(join(web, "manifest.webmanifest"), "{}");
	await Bun.write(join(dir, "secret.txt"), "outside the web root");

	fake = await fakeIdp(client);
	Object.assign(Bun.env, {
		DB_FILE_NAME: join(dir, "sqlite.db"),
		ORIGIN,
		TILLIA_OIDC_ISSUER: fake.issuer,
		TILLIA_OIDC_CLIENT_ID: client.id,
		TILLIA_OIDC_CLIENT_SECRET: client.secret,
		API_KEY: MCP_KEY,
		ENCRYPTION_KEY:
			"3f9a1c0e7b2d4f6a8c1e3b5d7f9a2c4e6b8d0f1a3c5e7b9d2f4a6c8e0b1d3f5a",
		WITHINGS_CLIENT_ID: "withings-client",
		WITHINGS_CLIENT_SECRET: "withings-secret",
		WITHINGS_REDIRECT_URI: "https://tillia-api.test/api/withings/callback",
		GARMIN_ADMIN_KEY: "garmin-admin",
		// Nothing listens here: the Garmin service is down.
		GARMIN_API_URL: "http://127.0.0.1:9",
		STATIC_DIR: web,
		// No reading service: the records tests give the queue a stub reader.
		AI_BASE_URL: "",
	});
	({ app } = await import("../src/app.ts"));
	const { db } = await import("../src/db/index.ts");
	const schema = await import("../src/db/schema.ts");
	const { hashApiKey } = await import("../src/lib/api-key.ts");
	await db.insert(schema.users).values({
		id: member.sub,
		name: member.name,
		email: member.email,
		password: "",
		apiKeyHash: hashApiKey(MEMBER_KEY),
	});
});

afterAll(async () => {
	fake.stop();
	await rm(dir, { recursive: true, force: true });
});

const request = (path: string, init?: RequestInit) =>
	app.request(new URL(path, ORIGIN), init);
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/**
 * The provider's access token for `user`, for `aud`, as an MCP gateway holds
 * one. `user` has signed in to tillia before (the users row a first
 * sign-in makes is there): the provider's tokens count only for someone
 * tillia knows.
 */
async function idpToken(
	user: { sub: string; email: string; name: string },
	aud: string,
) {
	const { db } = await import("../src/db/index.ts");
	const schema = await import("../src/db/schema.ts");
	await db
		.insert(schema.users)
		.values({
			id: user.sub,
			email: user.email,
			name: user.name,
			password: "",
			apiKeyHash: `unused-${user.sub}`,
		})
		.onConflictDoNothing();
	return fake.accessToken(user, aud);
}

describe("MCP: an OAuth sign-in is the only way in", () => {
	const rpc = (body: unknown, headers: Record<string, string>, path = "/mcp") =>
		request(path, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json, text/event-stream",
				...headers,
			},
			body: JSON.stringify(body),
		});
	const initialize = {
		jsonrpc: "2.0",
		id: 1,
		method: "initialize",
		params: {
			protocolVersion: "2025-03-26",
			capabilities: {},
			clientInfo: { name: "test", version: "1" },
		},
	};

	// The old shared API_KEY had no member, so whatever it read was everyone's.
	// It and a member's personal key are both refused, with the 401 that tells
	// an MCP client where to sign in.
	test("no key, the old shared key or a personal key: 401, pointing at the OAuth metadata", async () => {
		for (const headers of [{}, bearer(MCP_KEY), bearer(MEMBER_KEY)]) {
			for (const path of ["/mcp", "/mcp/"]) {
				const res = await rpc(initialize, headers, path);
				expect(res.status).toBe(401);
				expect(res.headers.get("www-authenticate")).toBe(
					`Bearer resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource"`,
				);
			}
		}
	});
});

describe("MCP with the provider's access token (an MCP gateway)", () => {
	const call = async (
		user: { sub: string; email: string; name: string },
		name: string,
		args: Record<string, unknown> = {},
	) => {
		const res = await request("/mcp", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json, text/event-stream",
				...bearer(await idpToken(user, ORIGIN)),
			},
			body: JSON.stringify({
				jsonrpc: "2.0",
				id: 1,
				method: name === "tools/list" ? name : "tools/call",
				params: name === "tools/list" ? {} : { name, arguments: args },
			}),
		});
		expect(res.status).toBe(200);
		const raw = await res.text();
		const data = raw.startsWith("{")
			? raw
			: (raw.match(/^data: (.*)$/m)?.[1] ?? "null");
		return (JSON.parse(data) as { result: Record<string, unknown> }).result;
	};
	const payload = (result: Record<string, unknown>) =>
		JSON.parse((result.content as { text: string }[])[0]?.text ?? "null");

	// MCP clients sign in with tillia's own OAuth, whatever the mode: the
	// provider stays behind tillia's sign-in page.
	test("metadata names tillia as the authorization server, for MCP clients to sign in", async () => {
		const res = await request("/.well-known/oauth-protected-resource/mcp");
		expect(await res.json()).toMatchObject({
			resource: ORIGIN,
			authorization_servers: [ORIGIN],
		});
	});

	test("a member gets every tool", async () => {
		const result = await call(member, "tools/list");
		expect(
			(result.tools as { name: string }[]).map((t) => t.name).sort(),
		).toEqual([
			"delete_cycle_day",
			"get_activity",
			"get_cycle_overview",
			"get_daily_metrics",
			"get_health_flags",
			"get_lab_results",
			"get_lab_summary",
			"get_profile",
			"get_sleep_night",
			"get_sync_status",
			"list_activities",
			"list_documents",
			"log_cycle_day",
			"read_document",
			"summarize_activities",
			"sync_integrations",
		]);
	});

	test("body metrics and recovery are the caller's own, a day per row", async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const yesterday = new Date(Date.now() - 86_400_000);
		const row = (
			userId: string,
			type: "weight" | "resting_heart_rate",
			value: number,
		) => ({
			source: type === "weight" ? ("withings" as const) : ("garmin" as const),
			type,
			label: type,
			unit: type === "weight" ? "kg" : "bpm",
			value,
			observedAt: yesterday,
			userId,
			integrationId: `int-${userId}`,
		});
		await db
			.insert(schema.observations)
			.values([
				row(member.sub, "weight", 72.5),
				row("someone-else", "weight", 99),
				row(member.sub, "resting_heart_rate", 48),
			]);
		const body = payload(
			await call(member, "get_daily_metrics", { source: "withings" }),
		);
		expect(body.days).toHaveLength(1);
		expect(body.days[0].weight).toBe(72.5);
		expect(body.units.weight).toBe("kg");
		const recovery = payload(
			await call(member, "get_daily_metrics", { source: "garmin" }),
		);
		expect(recovery.days[0].resting_heart_rate).toBe(48);
		const stranger = { sub: "stranger", email: "s@example.com", name: "S" };
		expect(
			payload(await call(stranger, "get_daily_metrics", { source: "withings" }))
				.days,
		).toHaveLength(0);
	});

	// Her agent logs the temperature on waking and the flow when it comes up
	// later: neither may wipe the other, and nobody else sees her cycle.
	test("cycle days merge what each call brings, and stay the caller's", async () => {
		const her = { sub: "member-cycle", email: "c@example.com", name: "C" };
		await call(her, "log_cycle_day", {
			date: "2026-11-03",
			temperatureC: 36.4,
		});
		const logged = payload(
			await call(her, "log_cycle_day", { date: "2026-11-03", flow: "medium" }),
		);
		expect(logged.day).toMatchObject({
			date: "2026-11-03",
			temperatureC: 36.4,
			flow: "medium",
		});
		// A medium flow started a cycle; today is its fifth day.
		expect(logged.current).toMatchObject({ start: "2026-11-03" });

		const overview = payload(
			await call(her, "get_cycle_overview", { today: "2026-11-07" }),
		);
		expect(overview.days).toHaveLength(1);
		expect(overview.current.day).toBe(5);

		const stranger = { sub: "stranger", email: "s@example.com", name: "S" };
		const theirs = payload(
			await call(stranger, "get_cycle_overview", { today: "2026-11-07" }),
		);
		expect(theirs.days).toHaveLength(0);
		expect(theirs.current).toBeNull();

		expect(
			payload(await call(her, "delete_cycle_day", { date: "2026-11-03" })),
		).toEqual({ deleted: true });
	});

	test("sync status never shows the tokens or the Garmin password", async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		// Someone of their own: the member's integrations are other tests' business.
		const syncer = {
			sub: "syncer",
			email: "syncer@example.com",
			name: "Syncer",
		};
		const { encrypt } = await import("../src/utils/crypto.ts");
		await db.insert(schema.integrations).values({
			vendor: "garmin",
			accessToken: encrypt("SECRET-ACCESS"),
			refreshToken: encrypt("SECRET-REFRESH"),
			garminEmail: encrypt("ada@example.com"),
			garminPassword: encrypt("SECRET-PASSWORD"),
			userId: syncer.sub,
		});
		const result = await call(syncer, "get_sync_status");
		const text = (result.content as { text: string }[])[0]?.text ?? "";
		expect(text).not.toContain("SECRET");
		expect(payload(result).integrations[0]).toMatchObject({ vendor: "garmin" });
	});

	test("activities go through the app's own API, as the caller", async () => {
		expect(payload(await call(member, "list_activities"))).toEqual({
			activities: [],
			total: 0,
			nextCursor: null,
		});
	});

	// Clients decide from annotations what runs without asking: a read the
	// member can always approve, a delete they must confirm. A tool that says
	// it only reads but writes (or the reverse) defeats that.
	test("every tool declares what it does to the data, and the shape it returns", async () => {
		const { tools } = (await call(member, "tools/list")) as {
			tools: {
				name: string;
				outputSchema?: unknown;
				annotations?: Record<string, boolean>;
			}[];
		};
		const writes = ["log_cycle_day", "delete_cycle_day", "sync_integrations"];
		for (const tool of tools) {
			expect(tool.outputSchema, tool.name).toBeDefined();
			expect(tool.annotations?.readOnlyHint, tool.name).toBe(
				!writes.includes(tool.name),
			);
			expect(tool.annotations?.destructiveHint, tool.name).toBe(
				tool.name === "delete_cycle_day",
			);
			// Only a sync reaches past Tillia, to Withings and Garmin.
			expect(tool.annotations?.openWorldHint, tool.name).toBe(
				tool.name === "sync_integrations",
			);
		}
	});

	test("structured content and text carry the same answer, for either kind of client", async () => {
		const stranger = { sub: "stranger", email: "s@example.com", name: "S" };
		const result = await call(member, "get_profile");
		expect(result.structuredContent).toEqual(payload(result));
		expect(payload(result)).toMatchObject({ name: member.name });
		expect(payload(await call(stranger, "get_profile"))).toMatchObject({
			name: stranger.name,
		});
	});

	// The old recovery tool returned an empty table for a WHOOP type asked of
	// Garmin; a model then reads "no data" instead of "wrong question".
	test("a type from another source is an error naming the source's own types", async () => {
		const result = await call(member, "get_daily_metrics", {
			source: "garmin",
			types: ["recovery_score"],
		});
		expect(result.isError).toBe(true);
		const message = (result.content as { text: string }[])[0]?.text ?? "";
		expect(message).toContain("Not garmin types: recovery_score");
		expect(message).toContain("resting_heart_rate");
	});

	test("a sleep night is the caller's own, without the per-minute heart rate", async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const stranger = { sub: "stranger", email: "s@example.com", name: "S" };
		const sleeper = {
			sub: "mcp-sleeper",
			email: "sleeper@example.com",
			name: "Sleeper",
		};
		const at = (iso: string) => new Date(iso);
		await db.insert(schema.sleepNights).values({
			userId: sleeper.sub,
			integrationId: `int-${sleeper.sub}`,
			date: "2026-09-02",
			startGmt: at("2026-09-01T22:00:00Z"),
			endGmt: at("2026-09-02T06:00:00Z"),
			localOffsetMs: 0,
			score: 81,
			stages: [],
			heartRate: [
				{ t: 1, bpm: 50 },
				{ t: 2, bpm: 51 },
			] as never,
		});
		const night = payload(await call(sleeper, "get_sleep_night"));
		expect(night).toMatchObject({ date: "2026-09-02", score: 81 });
		expect(night.heartRate).toBeUndefined();
		expect(night.heartRateSamples).toBe(2);
		const theirs = await call(stranger, "get_sleep_night", {
			date: "2026-09-02",
		});
		expect(theirs.isError).toBe(true);
	});

	// A sync started by an assistant runs the caller's integrations, never the
	// member's whose integration happens to exist.
	test("sync_integrations syncs only the caller's integrations", async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { encrypt } = await import("../src/utils/crypto.ts");
		const other = { sub: "mcp-other", email: "o@example.com", name: "O" };
		await idpToken(other, ORIGIN);
		await db.insert(schema.integrations).values({
			vendor: "withings",
			accessToken: encrypt("someone-elses-token"),
			userId: other.sub,
		});
		const synced = payload(await call(member, "sync_integrations"));
		expect(synced.results).toEqual([
			{ source: "withings", status: "error", error: "Integration not found" },
			{ source: "garmin", status: "error", error: "Integration not found" },
		]);
	});

	// 2026-07-28 clients send no initialize: the version and capabilities come
	// with every request, and every result says it is complete.
	test("a 2026-07-28 client discovers the server and calls a tool without a handshake", async () => {
		const modern = async (method: string, params: Record<string, unknown>) => {
			const res = await request("/mcp", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Accept: "application/json, text/event-stream",
					"MCP-Protocol-Version": "2026-07-28",
					"Mcp-Method": method,
					...(typeof params.name === "string"
						? { "Mcp-Name": params.name }
						: {}),
					...bearer(await idpToken(member, ORIGIN)),
				},
				body: JSON.stringify({
					jsonrpc: "2.0",
					id: 1,
					method,
					params: {
						...params,
						_meta: {
							"io.modelcontextprotocol/protocolVersion": "2026-07-28",
							"io.modelcontextprotocol/clientCapabilities": {},
						},
					},
				}),
			});
			expect(res.status).toBe(200);
			const raw = await res.text();
			const data = raw.startsWith("{")
				? raw
				: (raw.match(/^data: (.*)$/m)?.[1] ?? "null");
			return (JSON.parse(data) as { result: Record<string, unknown> }).result;
		};
		const discovered = await modern("server/discover", {});
		expect(JSON.stringify(discovered)).toContain("2026-07-28");
		const profile = await modern("tools/call", {
			name: "get_profile",
			arguments: {},
		});
		expect(profile.resultType).toBe("complete");
		expect(profile.structuredContent).toMatchObject({ name: member.name });
	});
});

describe("cron (a user's personal key)", () => {
	test("the key finds the user; without an integration there is nothing to sync", async () => {
		for (const vendor of ["withings", "garmin"]) {
			const res = await request(`/api/cron/${vendor}`, {
				method: "POST",
				headers: bearer(MEMBER_KEY),
			});
			expect(res.status).toBe(404);
			expect(await res.json()).toEqual({ error: "Integration not found" });
		}
	});

	test("refused without the key or with an unknown one", async () => {
		const none = await request("/api/cron/garmin", { method: "POST" });
		expect(none.status).toBe(401);
		const unknown = await request("/api/cron/garmin", {
			method: "POST",
			headers: bearer("tillia_sk_nobody"),
		});
		expect(unknown.status).toBe(401);
		expect(await unknown.json()).toMatchObject({ error: "invalid_token" });
	});

	// The web app's Sync button is signed in, not keyed: with only the key's
	// hash stored there's no key to call /cron/:vendor with, and none is needed.
	test("the web app's Sync works with no personal key in hand", async () => {
		const res = await request("/api/cron/sync", {
			method: "POST",
			headers: bearer(await idpToken(member, ORIGIN)),
		});
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({
			results: [
				{ source: "withings", status: "error", error: "Integration not found" },
				{ source: "garmin", status: "error", error: "Integration not found" },
			],
		});
	});

	test("needs no Origin: the key is not an ambient credential", async () => {
		const res = await request("/api/cron/withings", {
			method: "POST",
			headers: { ...bearer(MEMBER_KEY), Origin: "https://elsewhere.test" },
		});
		expect(await res.json()).toEqual({ error: "Integration not found" });
	});
});

describe("Withings OAuth", () => {
	// WITHINGS_REDIRECT_URI here is another host, so the callback answers only
	// once `relayed` to ORIGIN.
	test("a callback that can't be used needs no sign-in and lands on the web app", async () => {
		const res = await request("/api/withings/callback?relayed=1");
		expect(res.status).toBe(302);
		expect(res.headers.get("location")).toBe(
			`${ORIGIN}/withings/callback?error=invalid_request&success=false`,
		);

		const stale = await request(
			`/api/withings/callback?relayed=1&code=c&state=${member.sub}:1`,
		);
		expect(stale.headers.get("location")).toBe(
			`${ORIGIN}/withings/callback?error=invalid_state&success=false`,
		);
	});

	// The state says whose integration gets the Withings account, so only
	// /connect may make one.
	test("a state /connect didn't sign is refused, however fresh", async () => {
		const token = await idpToken(member, ORIGIN);
		const res = await request("/api/withings/connect", {
			headers: bearer(token),
		});
		const { url } = (await res.json()) as { url: string };
		const signed = new URL(url).searchParams.get("state") ?? "";
		const [, initiatedAt, signature] = signed.split(":");

		for (const state of [
			`${member.sub}:${Date.now()}`,
			`stranger:${initiatedAt}:${signature}`,
			`${member.sub}:${Date.now() + 1}:${signature}`,
		]) {
			const forged = await request(
				`/api/withings/callback?relayed=1&code=c&state=${encodeURIComponent(state)}`,
			);
			expect(forged.headers.get("location"), state).toBe(
				`${ORIGIN}/withings/callback?error=invalid_state&success=false`,
			);
		}

		// The genuine one gets as far as the code exchange (Withings says no).
		const { cookie } = await signInWithProvider(member);
		const withings = spyOn(globalThis, "fetch").mockResolvedValueOnce(
			Response.json({ status: 601, error: "invalid code", body: {} }),
		);
		const genuine = await request(
			`/api/withings/callback?relayed=1&code=c&state=${encodeURIComponent(signed)}`,
			{ headers: { cookie } },
		);
		withings.mockRestore();
		expect(genuine.headers.get("location")).toBe(
			`${ORIGIN}/withings/callback?error=internal_error&success=false`,
		);
	});

	// The cookie belongs to ORIGIN, and Withings sends the browser to the other
	// host: without this hop nobody could ever finish connecting. Once only, or
	// a server behind both hosts would loop.
	test("a callback on the registered host is relayed to ORIGIN once, then finishes with the session", async () => {
		const token = await idpToken(member, ORIGIN);
		const res = await request("/api/withings/connect", {
			headers: bearer(token),
		});
		const state = new URL(
			((await res.json()) as { url: string }).url,
		).searchParams.get("state");

		const arrived = await app.request(
			`https://tillia-api.test/api/withings/callback?code=c&state=${encodeURIComponent(state ?? "")}`,
		);
		const relayed = new URL(arrived.headers.get("location") ?? "");
		expect(relayed.origin + relayed.pathname).toBe(
			`${ORIGIN}/api/withings/callback`,
		);
		expect(Object.fromEntries(relayed.searchParams)).toEqual({
			code: "c",
			state: state ?? "",
			relayed: "1",
		});

		const { cookie } = await signInWithProvider(member);
		const withings = spyOn(globalThis, "fetch").mockResolvedValueOnce(
			Response.json({ status: 601, error: "invalid code", body: {} }),
		);
		const done = await request(relayed.pathname + relayed.search, {
			headers: { cookie },
		});
		withings.mockRestore();
		// Past the session check, as far as Withings refusing the code.
		expect(done.headers.get("location")).toBe(
			`${ORIGIN}/withings/callback?error=internal_error&success=false`,
		);
	});

	test("connect sends Withings the redirect URI registered with it", async () => {
		const token = await idpToken(member, ORIGIN);
		const res = await request("/api/withings/connect", {
			headers: bearer(token),
		});
		const { url } = (await res.json()) as { url: string };
		expect(new URL(url).searchParams.get("redirect_uri")).toBe(
			"https://tillia-api.test/api/withings/callback",
		);
	});
});

describe("the provider's bearer tokens (an MCP gateway, CLI clients of the API)", () => {
	test("a token for this origin and a member gets in", async () => {
		const res = await request("/api/me", {
			headers: bearer(await idpToken(member, ORIGIN)),
		});
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({ id: member.sub });
	});

	test("a token for another audience is refused", async () => {
		const res = await request("/api/me", {
			headers: bearer(await idpToken(member, "https://music.test")),
		});
		expect(res.status).toBe(401);
	});

	// The provider may mint tokens for tillia's audience for anyone it
	// knows; only someone who signed in to tillia (and so has a users row)
	// gets in with one, and the token doesn't make the row.
	test("a provider account that never signed in to tillia is refused", async () => {
		const newcomer = { sub: "newcomer", email: "eve@example.com", name: "Eve" };
		const res = await request("/api/me", {
			headers: bearer(await fake.accessToken(newcomer, ORIGIN)),
		});
		expect(res.status).toBe(401);
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { eq } = await import("drizzle-orm");
		expect(
			await db
				.select()
				.from(schema.users)
				.where(eq(schema.users.id, newcomer.sub)),
		).toHaveLength(0);
	});

	test("the personal key is not a sign-in", async () => {
		const res = await request("/api/me", { headers: bearer(MEMBER_KEY) });
		expect(res.status).toBe(401);
	});
});

describe("the personal API key", () => {
	test("is not part of the profile", async () => {
		const res = await request("/api/me", {
			headers: bearer(await idpToken(member, ORIGIN)),
		});
		expect(JSON.stringify(await res.json())).not.toContain(MEMBER_KEY);
	});

	// Only its SHA-256 is stored: a copy of the database can't be replayed
	// as anyone's key, so the key can't be read back either, only replaced.
	test("can't be read back, only made anew, shown once, never cached", async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { eq } = await import("drizzle-orm");
		const owner = { sub: "rotator", email: "rot@example.com", name: "Rot" };
		const as = bearer(await idpToken(owner, ORIGIN));

		expect((await request("/api/me/api-key", { headers: as })).status).toBe(
			404,
		);
		const signedOut = await request("/api/me/api-key", {
			method: "POST",
			headers: { Origin: ORIGIN },
		});
		expect(signedOut.status).toBe(401);

		const first = await request("/api/me/api-key", {
			method: "POST",
			headers: as,
		});
		expect(first.headers.get("cache-control")).toBe("no-store");
		const { apiKey } = (await first.json()) as { apiKey: string };
		expect(apiKey).toMatch(/^tillia_sk_[0-9a-f]{64}$/);

		const [row] = await db
			.select()
			.from(schema.users)
			.where(eq(schema.users.id, owner.sub));
		expect(JSON.stringify(row)).not.toContain(apiKey);
		expect(JSON.stringify(row)).not.toContain(apiKey.slice(11));

		const cron = (key: string) =>
			request("/api/cron/garmin", { method: "POST", headers: bearer(key) });
		expect((await cron(apiKey)).status).toBe(404); // in, nothing to sync

		// A new key: the old one stops working at once.
		const second = await request("/api/me/api-key", {
			method: "POST",
			headers: as,
		});
		const { apiKey: replaced } = (await second.json()) as { apiKey: string };
		expect(replaced).not.toBe(apiKey);
		expect((await cron(apiKey)).status).toBe(401);
		expect((await cron(replaced)).status).toBe(404);
	});

	// The hash of a key isn't a key: a leaked hash must not get in either.
	test("its stored hash is refused as a key", async () => {
		const { hashApiKey } = await import("../src/lib/api-key.ts");
		const res = await request("/api/cron/garmin", {
			method: "POST",
			headers: bearer(hashApiKey(MEMBER_KEY)),
		});
		expect(res.status).toBe(401);
	});
});

/**
 * Tokens, passwords and keys are stored to be used by the server, never to
 * be shown: no route or MCP tool may answer with one, encrypted or not (a
 * ciphertext in a response is one step from the plaintext for whoever
 * also gets the key).
 */
describe("no response carries a stored secret", () => {
	const owner = { sub: "keeper", email: "keeper@example.com", name: "Keeper" };
	const SECRET_COLUMNS = /token|password|secret|api_?key|garmin_?email/i;

	test("integrations, Garmin status, the profile and sync_status", async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { eq } = await import("drizzle-orm");
		const { encrypt } = await import("../src/utils/crypto.ts");
		await db.insert(schema.integrations).values([
			{
				vendor: "withings",
				accessToken: encrypt("SECRET-ACCESS"),
				refreshToken: encrypt("SECRET-REFRESH"),
				externalUserId: "42",
				expiresAt: new Date(),
				userId: owner.sub,
			},
			{
				vendor: "garmin",
				garminEmail: encrypt("keeper@example.com"),
				garminPassword: encrypt("SECRET-PASSWORD"),
				userId: owner.sub,
			},
		]);
		const stored = await db
			.select()
			.from(schema.integrations)
			.where(eq(schema.integrations.userId, owner.sub));
		const needles = [
			"SECRET",
			...stored.flatMap((r) => [
				r.accessToken,
				r.refreshToken,
				r.garminEmail,
				r.garminPassword,
			]),
		].filter((v): v is string => !!v);

		const as = bearer(await idpToken(owner, ORIGIN));
		const bodies: string[] = [];
		const list = await request("/api/integrations", { headers: as });
		const rows = (await list.json()) as Record<string, unknown>[];
		expect(rows).toHaveLength(2);
		for (const row of rows)
			for (const column of Object.keys(row))
				expect(column).not.toMatch(SECRET_COLUMNS);
		bodies.push(JSON.stringify(rows));
		for (const path of ["/api/garmin/status", "/api/me"])
			bodies.push(await (await request(path, { headers: as })).text());

		const rpc = await request("/mcp", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json, text/event-stream",
				...as,
			},
			body: JSON.stringify({
				jsonrpc: "2.0",
				id: 1,
				method: "tools/call",
				params: { name: "get_sync_status", arguments: {} },
			}),
		});
		bodies.push(await rpc.text());

		// Deleting answers with what went, never the row itself.
		for (const row of rows) {
			const res = await request(`/api/integrations/${row.id}`, {
				method: "DELETE",
				headers: as,
			});
			expect(res.status).toBe(200);
			bodies.push(await res.text());
		}

		for (const body of bodies)
			for (const needle of needles) expect(body).not.toContain(needle);
	});
});

describe("Garmin", () => {
	// The service keeps one session per account: connect must sign in with
	// the member's own email and password, under her integration's id, or
	// nothing she connects can ever sync.
	const connect = async (signIn: (body: Record<string, string>) => boolean) => {
		const calls: {
			path: string;
			key: string | null;
			body: Record<string, string>;
		}[] = [];
		const garmin = Bun.serve({
			port: 0,
			async fetch(req) {
				const body = (await req.json().catch(() => ({}))) as Record<
					string,
					string
				>;
				const path = new URL(req.url).pathname;
				calls.push({ path, key: req.headers.get("X-API-Key"), body });
				return signIn(body)
					? Response.json({ status: "success" })
					: Response.json({ error: "401 Unauthorized" }, { status: 401 });
			},
		});
		Bun.env.GARMIN_API_URL = garmin.url.origin;
		try {
			const res = await request("/api/garmin/connect", {
				method: "POST",
				headers: {
					...bearer(await idpToken(member, ORIGIN)),
					"Content-Type": "application/json",
				},
				body: JSON.stringify({ email: "ada@example.com", password: "pw" }),
			});
			const status = await request("/api/garmin/status", {
				headers: bearer(await idpToken(member, ORIGIN)),
			});
			return {
				res,
				calls,
				status: (await status.json()) as { connected: boolean },
			};
		} finally {
			Bun.env.GARMIN_API_URL = "http://127.0.0.1:9";
			garmin.stop(true);
		}
	};

	test("a sign-in Garmin refuses connects nothing and says so", async () => {
		const { res, calls, status } = await connect(() => false);
		expect(res.status).toBe(422);
		expect(calls[0]).toMatchObject({
			path: "/update-credentials",
			key: "garmin-admin",
			body: { email: "ada@example.com", password: "pw" },
		});
		expect(status.connected).toBe(false);
	});

	test("connect signs in with the member's credentials under her account", async () => {
		const { res, calls, status } = await connect(() => true);
		expect(res.status).toBe(201);
		expect(calls[0]?.body.account).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
		expect(status.connected).toBe(true);
		// A copy of the database doesn't give her Garmin sign-in away.
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { and, eq } = await import("drizzle-orm");
		const [row] = await db
			.select()
			.from(schema.integrations)
			.where(
				and(
					eq(schema.integrations.userId, member.sub),
					eq(schema.integrations.vendor, "garmin"),
				),
			);
		expect(row?.garminEmail).toStartWith("v1:");
		expect(row?.garminPassword).toStartWith("v1:");
		expect(JSON.stringify(row)).not.toContain("ada@example.com");
		// The history import is queued for her integration, walking back from
		// this month with no floor, rather than holding the connect request.
		const [job] = await db
			.select()
			.from(schema.jobs)
			.where(eq(schema.jobs.integrationId, row?.id ?? ""));
		expect(job).toMatchObject({ kind: "import", userId: member.sub });
		expect(job?.startDate).toBeNull();
		await request("/api/garmin/disconnect", {
			method: "DELETE",
			headers: bearer(await idpToken(member, ORIGIN)),
		});
	});
});

describe("Garmin overnight signals", () => {
	// The early-warning features read these. A day the watch hasn't synced
	// comes back with every field null: it must store nothing (a stored
	// placeholder would later be "updated" into a lie), and the next sync must
	// still be able to fill the day.
	test("are stored, null days skipped, and a later sync fills them", async () => {
		const dayjs = (await import("dayjs")).default;
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { encrypt } = await import("../src/utils/crypto.ts");
		const { GarminClient } = await import("../src/lib/garmin/sdk.ts");
		const { eq } = await import("drizzle-orm");

		const userId = "overnight-member";
		const yesterday = dayjs().subtract(1, "day").format("YYYY-MM-DD");
		const today = dayjs().format("YYYY-MM-DD");
		let watchSynced = false;

		const garmin = Bun.serve({
			port: 0,
			fetch(req) {
				const url = new URL(req.url);
				const date = url.searchParams.get("date");
				const filled = date === yesterday || watchSynced;
				switch (url.pathname) {
					case "/update-credentials":
						return Response.json({ status: "success" });
					case "/respiration":
						return Response.json({
							avgSleepRespirationValue: filled ? 12 : null,
						});
					case "/spo2":
						// Pulse Ox off yesterday: null even though the watch synced.
						return Response.json({
							avgSleepSpO2: date === today && watchSynced ? 96 : null,
						});
					case "/stress":
						return Response.json({ avgStressLevel: filled ? 19 : null });
					case "/user/summary":
						// Today is still being walked: a partial total the later
						// sync must replace, never add a second row beside.
						return Response.json({
							totalSteps: date === yesterday ? 8000 : watchSynced ? 3400 : 1200,
							moderateIntensityMinutes: filled ? 24 : null,
							vigorousIntensityMinutes: filled ? 12 : null,
							bodyBatteryHighestValue: filled ? 94 : null,
							bodyBatteryLowestValue: filled ? 30 : null,
							totalKilocalories: filled ? 2517 : null,
							activeKilocalories: filled ? 332 : null,
							bmrKilocalories: filled ? 2185 : null,
						});
					case "/body-battery":
						return Response.json(
							[yesterday, today].map((d) => ({
								date: d,
								charged: d === yesterday || watchSynced ? 46 : null,
								drained: d === yesterday || watchSynced ? 40 : null,
							})),
						);
					default:
						return new Response("{}", { status: 404 });
				}
			},
		});
		Bun.env.GARMIN_API_URL = garmin.url.origin;
		try {
			const integration = {
				id: "overnight-garmin",
				vendor: "garmin" as const,
				userId,
				garminEmail: encrypt("ada@example.com"),
				garminPassword: encrypt("pw"),
			};
			await db.insert(schema.integrations).values(integration);
			const row = (
				await db
					.select()
					.from(schema.integrations)
					.where(eq(schema.integrations.id, integration.id))
			)[0] as typeof schema.integrations.$inferSelect;
			const stored = async () =>
				(
					await db
						.select()
						.from(schema.observations)
						.where(eq(schema.observations.userId, userId))
				)
					.map(
						(o) =>
							`${dayjs(o.observedAt).format("YYYY-MM-DD")} ${o.type} ${o.value} ${o.unit}`,
					)
					.sort();

			const from = dayjs().subtract(1, "day").toDate();
			await new GarminClient().syncMeasurements(row, from);
			expect(await stored()).toEqual(
				[
					`${yesterday} sleep_respiration_avg 12 brpm`,
					`${yesterday} stress_avg 19 score`,
					`${yesterday} body_battery_charged 46 score`,
					`${yesterday} body_battery_drained 40 score`,
					`${yesterday} steps 8000 steps`,
					`${yesterday} intensity_minutes_moderate 24 min`,
					`${yesterday} intensity_minutes_vigorous 12 min`,
					`${yesterday} body_battery_highest 94 score`,
					`${yesterday} body_battery_lowest 30 score`,
					`${yesterday} calories_total 2517 kcal`,
					`${yesterday} calories_active 332 kcal`,
					`${yesterday} calories_resting 2185 kcal`,
					`${today} steps 1200 steps`,
				].sort(),
			);

			watchSynced = true;
			await new GarminClient().syncMeasurements(row, from);
			expect(await stored()).toEqual(
				[
					`${yesterday} sleep_respiration_avg 12 brpm`,
					`${yesterday} stress_avg 19 score`,
					`${yesterday} body_battery_charged 46 score`,
					`${yesterday} body_battery_drained 40 score`,
					`${today} sleep_respiration_avg 12 brpm`,
					`${today} sleep_spo2_avg 96 %`,
					`${today} stress_avg 19 score`,
					`${today} body_battery_charged 46 score`,
					`${today} body_battery_drained 40 score`,
					`${yesterday} steps 8000 steps`,
					`${yesterday} intensity_minutes_moderate 24 min`,
					`${yesterday} intensity_minutes_vigorous 12 min`,
					`${today} steps 3400 steps`,
					`${today} intensity_minutes_moderate 24 min`,
					`${today} intensity_minutes_vigorous 12 min`,
					`${yesterday} body_battery_highest 94 score`,
					`${yesterday} body_battery_lowest 30 score`,
					`${today} body_battery_highest 94 score`,
					`${today} body_battery_lowest 30 score`,
					`${yesterday} calories_total 2517 kcal`,
					`${yesterday} calories_active 332 kcal`,
					`${yesterday} calories_resting 2185 kcal`,
					`${today} calories_total 2517 kcal`,
					`${today} calories_active 332 kcal`,
					`${today} calories_resting 2185 kcal`,
				].sort(),
			);
		} finally {
			Bun.env.GARMIN_API_URL = "http://127.0.0.1:9";
			garmin.stop(true);
		}
	});
});

describe("activities", () => {
	test("one opens with its summary while the Garmin service is down", async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const at = new Date("2026-09-01T07:00:00Z");
		await db.insert(schema.activities).values({
			id: "act1",
			garminActivityId: "1001",
			name: "Morning Run",
			typeKey: "running",
			startTimeLocal: at,
			startTimeGmt: at,
			userId: member.sub,
			integrationId: "int1",
		});
		const res = await request("/api/activities/act1", {
			headers: bearer(await idpToken(member, ORIGIN)),
		});
		expect(res.status).toBe(200);
		const body = (await res.json()) as {
			activity: { name: string };
			details: unknown;
			detailsError?: string;
		};
		expect(body.activity.name).toBe("Morning Run");
		expect(body.details).toBeNull();
		expect(body.detailsError).toBeTruthy();
	});
});

describe("serving the web app", () => {
	test("hashed assets are cached for good", async () => {
		const res = await request("/assets/index-abc123.js");
		expect(res.status).toBe(200);
		expect(res.headers.get("cache-control")).toBe(
			"public, max-age=31536000, immutable",
		);
	});

	test("a hashed asset from another build is a 404, not index.html", async () => {
		const res = await request("/assets/index-old999.js");
		expect(res.status).toBe(404);
		expect(await res.text()).not.toContain("<title>t</title>");
	});

	test("index.html, the service worker and the manifest are revalidated", async () => {
		for (const path of ["/", "/sw.js", "/manifest.webmanifest"]) {
			const res = await request(path);
			expect(res.status).toBe(200);
			expect(res.headers.get("cache-control")).toBe("no-cache");
		}
	});

	test("client-side routes get index.html", async () => {
		const res = await request("/exercise/abc");
		expect(await res.text()).toContain("<title>t</title>");
	});

	test("unknown API and auth paths are 404s, not the web app", async () => {
		for (const path of ["/api/nope", "/auth/nope", "/auth", "/auth/"]) {
			const res = await request(path);
			expect(res.status).toBe(404);
			expect(res.headers.get("content-type")).toContain("application/json");
		}
	});

	test("a malformed escape is a bad request, not a server error", async () => {
		for (const path of ["/%E0", "/assets/%E0.js"]) {
			const res = await request(path);
			expect(res.status).toBe(400);
		}
	});

	test("nothing outside the build is served", async () => {
		for (const path of ["/%2e%2e/secret.txt", "/..%2fsecret.txt"]) {
			const res = await request(path);
			expect(await res.text()).not.toContain("outside the web root");
		}
	});

	test("health", async () => {
		expect((await request("/health")).status).toBe(200);
	});
});

describe("sleep nights", () => {
	test("a night is the caller's own, and steps to the nights either side", async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const night = (userId: string, date: string) => ({
			date,
			startGmt: new Date(`${date}T00:00:00Z`),
			endGmt: new Date(`${date}T07:00:00Z`),
			localOffsetMs: 7_200_000,
			score: 80,
			quality: "GOOD",
			stages: [
				{
					start: Date.parse(`${date}T00:00:00Z`),
					end: Date.parse(`${date}T07:00:00Z`),
					stage: "light" as const,
				},
			],
			userId,
			integrationId: `int-${userId}`,
		});
		// Someone else's night is the newest: if scoping slipped, it would be
		// "latest" and the member's newest would gain a next.
		await db
			.insert(schema.sleepNights)
			.values([
				night(member.sub, "2026-10-05"),
				night(member.sub, "2026-10-07"),
				night(member.sub, "2026-10-08"),
				night("someone-else", "2026-10-09"),
			]);
		const get = async (path: string, who = member) =>
			request(path ? `/api/sleep/${path}` : "/api/sleep", {
				headers: bearer(await idpToken(who, ORIGIN)),
			});

		const latest = (await (await get("latest")).json()) as {
			stages: unknown[];
		};
		expect(latest).toMatchObject({
			date: "2026-10-08",
			previous: "2026-10-07",
			next: null,
			localOffsetMs: 7_200_000,
		});
		expect(latest.stages).toHaveLength(1);
		// A night without a recording (10-06) is stepped over, not shown empty.
		expect(await (await get("2026-10-07")).json()).toMatchObject({
			previous: "2026-10-05",
			next: "2026-10-08",
		});
		expect((await get("2026-10-09")).status).toBe(404);
		// The page's swipeable strip: the caller's nights only, oldest first.
		expect(await (await get("")).json()).toEqual({
			dates: ["2026-10-05", "2026-10-07", "2026-10-08"],
		});
		const stranger = { sub: "stranger", email: "s@example.com", name: "S" };
		expect((await get("latest", stranger)).status).toBe(404);
	});
});

describe("early-warning flags", () => {
	const sick = { sub: "flag-sick", email: "sick@example.com", name: "Sick" };
	const well = { sub: "flag-well", email: "well@example.com", name: "Well" };
	const today = "2026-11-10";
	const daysAgo = (n: number) =>
		new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000)
			.toISOString()
			.slice(0, 10);

	test("one member's raised nights and heavy week flag only them", async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { default: dayjs } = await import("dayjs");
		const obs = (
			userId: string,
			type:
				| "resting_heart_rate"
				| "hrv_last_night_avg"
				| "sleep_respiration_avg",
			ago: number,
			value: number,
		) => ({
			source: "garmin" as const,
			type,
			label: type,
			unit: "x",
			value,
			observedAt: dayjs(daysAgo(ago)).toDate(),
			userId,
			integrationId: `int-${userId}`,
		});
		// 28 steady nights each; the last two (ago 1 and 0) are off for one member only.
		const nights = (userId: string, off: boolean) =>
			Array.from({ length: 30 }, (_, i) => 29 - i).flatMap((ago) => {
				const bad = off && ago <= 1;
				return [
					obs(userId, "resting_heart_rate", ago, bad ? 60 : 52),
					// HRV dips a little for 3 more nights before: below baseline, no illness signal.
					obs(
						userId,
						"hrv_last_night_avg",
						ago,
						bad ? 35 : off && ago <= 4 ? 47 : 50,
					),
					obs(userId, "sleep_respiration_avg", ago, 14),
				];
			});
		await db
			.insert(schema.observations)
			.values([...nights(sick.sub, true), ...nights(well.sub, false)]);
		// A heavy week after steadier ones, theirs alone.
		const session = (userId: string, ago: number, load: number) => {
			const at = new Date(`${daysAgo(ago)}T07:00:00Z`);
			return {
				garminActivityId: `${userId}-${ago}`,
				typeKey: "running",
				startTimeLocal: at,
				startTimeGmt: at,
				durationS: 3600,
				userId,
				integrationId: `int-${userId}`,
				metrics: { kind: "running", activityTrainingLoad: load } as never,
			};
		};
		await db
			.insert(schema.activities)
			.values(
				Array.from({ length: 28 }, (_, ago) =>
					session(sick.sub, ago, ago < 7 ? 200 : 100),
				),
			);

		const get = async (who: typeof sick) =>
			(await (
				await request(`/api/flags?today=${today}`, {
					headers: bearer(await idpToken(who, ORIGIN)),
				})
			).json()) as {
				flags: { kind: string; since: string; signals: string[] }[];
			};

		const mine = (await get(sick)).flags;
		expect(mine.map((f) => f.kind)).toEqual(["illness", "strain"]);
		expect(mine[0]).toMatchObject({ since: daysAgo(1) });
		expect((await get(well)).flags).toEqual([]);
		const stranger = { sub: "stranger", email: "s@example.com", name: "S" };
		expect((await get(stranger)).flags).toEqual([]);
		const noToken = await request(`/api/flags?today=${today}`);
		expect(noToken.status).toBe(401);
	});
});

describe("trends", () => {
	test("intraday heart rate without a range covers the last 30 days, as the page says", async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const hr = (daysAgo: number) => ({
			source: "garmin" as const,
			type: "heart_rate" as const,
			label: "Heart Rate",
			unit: "bpm",
			value: 60,
			observedAt: new Date(Date.now() - daysAgo * 86_400_000),
			userId: member.sub,
			integrationId: `int-${member.sub}`,
		});
		await db.insert(schema.observations).values([hr(200), hr(2)]);
		const res = await request("/api/trends/heart_rate", {
			headers: bearer(await idpToken(member, ORIGIN)),
		});
		const points = (await res.json()) as { date: string }[];
		expect(points.length).toBeGreaterThan(0);
		const oldest = Math.min(...points.map((p) => Date.parse(p.date)));
		expect(Date.now() - oldest).toBeLessThan(31 * 86_400_000);
	});
});

describe("profile: sex and birth date", () => {
	test("set on the caller, read back, and refused when not a real value", async () => {
		const headers = {
			...bearer(await idpToken(member, ORIGIN)),
			"Content-Type": "application/json",
		};
		const patch = (body: unknown) =>
			request("/api/me", {
				method: "PATCH",
				headers,
				body: JSON.stringify(body),
			});
		expect((await patch({ sex: "male", birthDate: "1990-01-15" })).status).toBe(
			200,
		);
		expect(await (await request("/api/me", { headers })).json()).toMatchObject({
			sex: "male",
			birthDate: "1990-01-15",
		});
		// Body-fat ranges hang on these: nothing else may land in them.
		expect((await patch({ sex: "other" })).status).toBe(400);
		expect((await patch({ birthDate: "15-01-1990" })).status).toBe(400);
		expect((await patch({ birthDate: "2999-01-01" })).status).toBe(400);
		// A refused change leaves what was there.
		expect(await (await request("/api/me", { headers })).json()).toMatchObject({
			sex: "male",
			birthDate: "1990-01-15",
		});
		expect((await patch({ sex: null })).status).toBe(200);
		expect(
			(
				(await (await request("/api/me", { headers })).json()) as {
					sex: unknown;
				}
			).sex,
		).toBeNull();
	});
});

/**
 * Feature flags change the whole app under whoever turns one on, so each is
 * that member's choice alone, off until they make it.
 */
describe("feature flags", () => {
	const trying = { sub: "trying", email: "trying@example.com", name: "Try" };
	const settled = { sub: "settled", email: "settled@example.com", name: "Set" };
	const as = async (user: typeof trying) => ({
		...bearer(await idpToken(user, ORIGIN)),
		"Content-Type": "application/json",
	});
	const flags = async (user: typeof trying) =>
		(
			(await (
				await request("/api/me", { headers: await as(user) })
			).json()) as { featureFlags: string[] }
		).featureFlags;
	const put = async (user: typeof trying, flag: string, body: unknown) =>
		(
			await request(`/api/me/feature-flags/${flag}`, {
				method: "PUT",
				headers: await as(user),
				body: JSON.stringify(body),
			})
		).status;

	test("off until a member turns one on, and only theirs", async () => {
		expect(await flags(trying)).toEqual([]);
		expect(await put(trying, "new-design", { enabled: true })).toBe(200);
		expect(await flags(trying)).toEqual(["new-design"]);
		expect(await flags(settled)).toEqual([]);

		// Another member's choice, either way, leaves theirs alone.
		expect(await put(settled, "new-design", { enabled: false })).toBe(200);
		expect(await flags(trying)).toEqual(["new-design"]);

		// Turning it on twice is still one choice, and there is a way back.
		expect(await put(trying, "new-design", { enabled: true })).toBe(200);
		expect(await put(trying, "new-design", { enabled: false })).toBe(200);
		expect(await flags(trying)).toEqual([]);
	});

	test("only known flags, only true or false, only signed in", async () => {
		expect(await put(trying, "no-such-flag", { enabled: true })).toBe(400);
		expect(await put(trying, "new-design", { enabled: "yes" })).toBe(400);
		expect(await put(trying, "new-design", {})).toBe(400);
		expect(await flags(trying)).toEqual([]);
		const anonymous = await request("/api/me/feature-flags/new-design", {
			method: "PUT",
			headers: { "Content-Type": "application/json", Origin: ORIGIN },
			body: JSON.stringify({ enabled: true }),
		});
		expect(anonymous.status).toBe(401);
	});
});

/**
 * First-run onboarding: a new member has no `onboardedAt`, which is what
 * sends the web app to /onboarding; finishing sets it for that member only.
 * Weight and height typed there land as the member's own `manual`
 * observations, never listed as an integration to disconnect.
 */
describe("onboarding", () => {
	const newcomer = { sub: "newcomer", email: "new@example.com", name: "New" };
	const bystander = { sub: "bystander", email: "by@example.com", name: "By" };
	const as = async (user: typeof newcomer) => ({
		...bearer(await idpToken(user, ORIGIN)),
		"Content-Type": "application/json",
	});
	const me = async (user: typeof newcomer) =>
		(await (await request("/api/me", { headers: await as(user) })).json()) as {
			name: string;
			onboardedAt: string | null;
		};

	test("a new member isn't onboarded until they finish, and finishing is theirs alone", async () => {
		expect((await me(newcomer)).onboardedAt).toBeNull();
		expect((await me(bystander)).onboardedAt).toBeNull();
		const res = await request("/api/me", {
			method: "PATCH",
			headers: await as(newcomer),
			body: JSON.stringify({ name: "  Nova  ", onboarded: true }),
		});
		expect(res.status).toBe(200);
		const after = await me(newcomer);
		expect(after.name).toBe("Nova");
		expect(after.onboardedAt).not.toBeNull();
		expect((await me(bystander)).onboardedAt).toBeNull();
		// Nothing un-finishes it, and a blank name isn't a name.
		for (const body of [{ onboarded: false }, { name: "   " }])
			expect(
				(
					await request("/api/me", {
						method: "PATCH",
						headers: await as(newcomer),
						body: JSON.stringify(body),
					})
				).status,
			).toBe(400);
	});

	test("weight and height are the member's own manual observations, not an integration", async () => {
		const res = await request("/api/me/body", {
			method: "POST",
			headers: await as(newcomer),
			body: JSON.stringify({ weightKg: 71.5, heightCm: 178 }),
		});
		expect(res.status).toBe(201);
		const types = (await (
			await request("/api/trends", { headers: await as(newcomer) })
		).json()) as { type: string; source: string }[];
		expect(types).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ type: "weight", source: "manual" }),
				expect.objectContaining({ type: "height", source: "manual" }),
			]),
		);
		const theirs = (await (
			await request("/api/trends", { headers: await as(bystander) })
		).json()) as { source: string }[];
		expect(theirs.some((t) => t.source === "manual")).toBe(false);
		const integrations = (await (
			await request("/api/integrations", { headers: await as(newcomer) })
		).json()) as { vendor: string }[];
		expect(integrations.map((i) => i.vendor)).not.toContain("manual");
		// A typo that would chart as a real reading is refused.
		expect(
			(
				await request("/api/me/body", {
					method: "POST",
					headers: await as(newcomer),
					body: JSON.stringify({ weightKg: 715 }),
				})
			).status,
		).toBe(400);
	});
});

/**
 * Background imports (lib/jobs.ts): connecting queues the history import
 * instead of holding the request for it, and every job waits its turn with
 * the hourly sync, since both drive the one garmin service.
 */
describe("background jobs", () => {
	test("imports share one lane with the sync: no two ever overlap", async () => {
		const { oneAtATime } = await import("../src/lib/sync.ts");
		const log: string[] = [];
		const work = (name: string) => async () => {
			log.push(`${name} start`);
			await Bun.sleep(5);
			log.push(`${name} end`);
		};
		await Promise.all([oneAtATime(work("a")), oneAtATime(work("b"))]);
		expect(log).toEqual(["a start", "a end", "b start", "b end"]);
	});

	test("an import whose integration was disconnected fails instead of running", async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { eq } = await import("drizzle-orm");
		const { enqueueImport, runJobs } = await import("../src/lib/jobs.ts");
		const job = await enqueueImport(
			{ id: "gone-integration", userId: member.sub },
			"2026-01-01",
		);
		await runJobs();
		// The worker may already be running from enqueueImport: wait it out.
		for (let i = 0; i < 50; i++) {
			const [row] = await db
				.select()
				.from(schema.jobs)
				.where(eq(schema.jobs.id, job?.id ?? ""));
			if (row?.status === "failed") {
				expect(row.error).toContain("disconnected");
				return;
			}
			await Bun.sleep(10);
		}
		throw new Error("the job never failed");
	});
});

/**
 * Two members, each with their own data: nothing one of them asks for, by
 * any route, may come back with the other's. Tillia is shared between
 * people, so a missing user filter is a leak of someone's health data.
 */
describe("one member never sees another's data", () => {
	const other = { sub: "member2", email: "grace@example.com", name: "Grace H" };
	const OTHER_KEY = "tillia_sk_other";
	// Five days back: the other tests use fiveDaysAgo and two days ago.
	const fiveDaysAgo = new Date(Date.now() - 5 * 86_400_000);
	const day = fiveDaysAgo.toISOString().slice(0, 10);

	beforeAll(async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		await db.insert(schema.users).values({
			id: other.sub,
			name: other.name,
			email: other.email,
			password: "",
			apiKeyHash: (await import("../src/lib/api-key.ts")).hashApiKey(OTHER_KEY),
		});
		const obs = (
			userId: string,
			type: "weight" | "heart_rate",
			value: number,
			at = fiveDaysAgo,
		) => ({
			source: type === "weight" ? ("withings" as const) : ("garmin" as const),
			type,
			label: type,
			unit: type === "weight" ? "kg" : "bpm",
			value,
			observedAt: at,
			userId,
			integrationId: `int-${userId}`,
		});
		await db
			.insert(schema.observations)
			.values([
				obs(member.sub, "weight", 71),
				obs(other.sub, "weight", 58),
				obs(
					member.sub,
					"heart_rate",
					50,
					new Date(fiveDaysAgo.getTime() + 60_000),
				),
				obs(
					other.sub,
					"heart_rate",
					90,
					new Date(fiveDaysAgo.getTime() + 120_000),
				),
			]);
	});

	const as = async (who: { sub: string; email: string; name: string }) => ({
		...bearer(await idpToken(who, ORIGIN)),
	});
	const valuesOf = async (
		who: { sub: string; email: string; name: string },
		entity: string,
	) => {
		const res = await request(
			`/api/trends/${entity}?startDate=${day}&endDate=${day}`,
			{ headers: await as(who) },
		);
		const rows = (await res.json()) as { value: number | null }[];
		return rows.flatMap((r) => (r.value === null ? [] : [r.value]));
	};

	test("trends: a day's weight is the caller's own", async () => {
		expect(await valuesOf(member, "weight")).toEqual([71]);
		expect(await valuesOf(other, "weight")).toEqual([58]);
	});

	// Weight is served like any other observation: its unit is the one the
	// sync stored, not a default that would label kilograms as a percentage.
	test("trends: weight comes back in kg", async () => {
		const res = await request(
			`/api/trends/weight?startDate=${day}&endDate=${day}`,
			{ headers: await as(member) },
		);
		const rows = (await res.json()) as { unit: string }[];
		expect(rows.map((r) => r.unit)).toEqual(["kg"]);
	});

	test("trends: the list of types is the caller's own, with its count", async () => {
		// All data shows one card per row: its counts are the caller's rows
		// only, never another member's.
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { eq } = await import("drizzle-orm");
		for (const who of [member, other]) {
			const listed = (await (
				await request("/api/trends", { headers: await as(who) })
			).json()) as { type: string; count: number; inferred: boolean }[];
			const stored = listed.filter((t) => !t.inferred);
			const rows = await db
				.select({ type: schema.observations.type })
				.from(schema.observations)
				.where(eq(schema.observations.userId, who.sub));
			const expected = new Map<string, number>();
			for (const r of rows)
				expected.set(r.type, (expected.get(r.type) ?? 0) + 1);
			expect(new Map(stored.map((t) => [t.type, t.count]))).toEqual(expected);
			expect(listed.length).toBeGreaterThan(0);
		}
	});

	test("trends: running figures come from the caller's runs only, a day's runs averaged", async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const at = new Date(`${day}T08:00:00Z`);
		const run = (
			id: string,
			userId: string,
			typeKey: string,
			metrics: Record<string, unknown>,
		) => ({
			garminActivityId: id,
			typeKey,
			startTimeLocal: at,
			startTimeGmt: at,
			metrics: metrics as never,
			userId,
			integrationId: `int-${userId}`,
		});
		await db.insert(schema.activities).values([
			// Two runs the same day: one point, their average.
			run("r1", member.sub, "running", {
				averageCadence: 150,
				averageSpeedMps: 2.5,
			}),
			run("r2", member.sub, "trail_running", {
				averageCadence: 160,
				averageSpeedMps: 2,
			}),
			// Not a run: its cadence must not count.
			run("s1", member.sub, "strength_training", { averageCadence: 10 }),
			// Another member's run never shows.
			run("o1", other.sub, "running", { averageCadence: 190 }),
		]);
		expect(await valuesOf(member, "run_cadence")).toEqual([155]);
		// Pace is seconds per km: 400 s at 2.5 m/s, 500 s at 2 m/s.
		expect(await valuesOf(member, "run_pace")).toEqual([450]);
		expect(await valuesOf(other, "run_cadence")).toEqual([190]);
		const listed = (await (
			await request("/api/trends", { headers: await as(member) })
		).json()) as { type: string; count: number }[];
		expect(listed.find((t) => t.type === "run_cadence")?.count).toBe(1);
	});

	test("trends: intraday heart rate is the caller's own", async () => {
		expect(await valuesOf(member, "heart_rate")).toEqual([50]);
		expect(await valuesOf(other, "heart_rate")).toEqual([90]);
	});
});

describe("the periodic sync (lib/scheduler.ts runs it)", () => {
	test("covers every member, one run at a time, one member's failure not stopping the next", async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { syncEveryone } = await import("../src/lib/sync.ts");
		// Two members' Garmin, without credentials: each fails on its own,
		// and neither stops the other being tried.
		await db.insert(schema.integrations).values([
			{ id: "garmin-member", vendor: "garmin", userId: member.sub },
			{ id: "garmin-member2", vendor: "garmin", userId: "member2" },
		]);
		const first = syncEveryone();
		// A second kick while one runs is dropped: the garmin service is one
		// process, and two runs would interleave its logins.
		expect(await syncEveryone()).toBeNull();
		const results = await first;
		// Everyone with a Garmin, these two among them (other tests add more).
		expect(results?.map((r) => r.userId)).toEqual(
			expect.arrayContaining([member.sub, "member2"]),
		);
		expect(results?.every((r) => r.failure)).toBe(true);
	});

	test("there is no sync route: nothing outside the server starts one", async () => {
		for (const path of ["/sync", "/api/sync"]) {
			const res = await request(path, { method: "POST" });
			expect(res.status).toBe(404);
		}
	});
});

// A server without the garmin service (TILLIA_GARMIN=off, or no Python in
// the install) must say so, so the web app can show why, instead of failing
// on a connection refused.
describe("Garmin unavailable", () => {
	test("status says so, and connecting is refused without calling a service", async () => {
		Bun.env.TILLIA_GARMIN = "off";
		try {
			const status = await request("/api/garmin/status", {
				headers: bearer(await idpToken(member, ORIGIN)),
			});
			expect(await status.json()).toMatchObject({ available: false });
			const res = await request("/api/garmin/connect", {
				method: "POST",
				headers: {
					...bearer(await idpToken(member, ORIGIN)),
					"Content-Type": "application/json",
				},
				body: JSON.stringify({ email: "ada@example.com", password: "pw" }),
			});
			expect(res.status).toBe(503);
		} finally {
			delete Bun.env.TILLIA_GARMIN;
		}
		const status = await request("/api/garmin/status", {
			headers: bearer(await idpToken(member, ORIGIN)),
		});
		expect(await status.json()).toMatchObject({ available: true });
	});
});

// What the web app reads to show "not set up here, see the docs" instead of
// a Connect button that fails. It is about the install, so it must never
// carry the values it is about: a client secret or a service key here would
// reach every member's browser.
/**
 * A WHOOP-format export uploaded by its member (the web app's session, or a
 * personal key from a script). It must land on the right days, be safe to
 * upload again, store nothing from a file it can't read, never overwrite a
 * Garmin night's timeline, and stay the uploader's own.
 */
describe("WHOOP export import", () => {
	const WHOOP_KEY = "tillia_sk_whoop_member";
	const owner = { sub: "whoop-member", email: "w@example.com", name: "W" };
	const stranger = { sub: "whoop-stranger", email: "x@example.com", name: "X" };

	const upload = (bytes: Uint8Array, headers: Record<string, string>) => {
		const form = new FormData();
		form.append("file", new File([bytes], "my_whoop_data.zip"));
		return request("/api/import/whoop", {
			method: "POST",
			headers,
			body: form,
		});
	};
	const db = async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { eq } = await import("drizzle-orm");
		return { db, schema, eq };
	};
	const rowsOf = async (userId: string) => {
		const { db: d, schema, eq } = await db();
		return {
			observations: await d
				.select()
				.from(schema.observations)
				.where(eq(schema.observations.userId, userId)),
			nights: await d
				.select()
				.from(schema.sleepNights)
				.where(eq(schema.sleepNights.userId, userId)),
			integrations: await d
				.select()
				.from(schema.integrations)
				.where(eq(schema.integrations.userId, userId)),
		};
	};

	beforeAll(async () => {
		const { db: d, schema } = await db();
		const { hashApiKey } = await import("../src/lib/api-key.ts");
		await d.insert(schema.users).values({
			id: owner.sub,
			name: owner.name,
			email: owner.email,
			password: "",
			apiKeyHash: hashApiKey(WHOOP_KEY),
		});
	});

	test("nothing without signing in or with a wrong key", async () => {
		// From the app's own origin but signed out (no Origin at all is a 403).
		expect((await upload(whoopZip(), { origin: ORIGIN })).status).toBe(401);
		expect((await upload(whoopZip(), bearer("tillia_sk_nope"))).status).toBe(
			401,
		);
	});

	test("a zip that isn't an export is refused, and nothing is stored", async () => {
		const res = await upload(zip({ "notes.txt": "hello" }), bearer(WHOOP_KEY));
		expect(res.status).toBe(400);
		expect(((await res.json()) as { error: string }).error).toContain(
			"physiological_cycles.csv",
		);
		const notZip = await upload(
			new TextEncoder().encode("hi"),
			bearer(WHOOP_KEY),
		);
		expect(notZip.status).toBe(400);
		// Not even the integration: a failed upload leaves no trace.
		expect(await rowsOf(owner.sub)).toEqual({
			observations: [],
			nights: [],
			integrations: [],
		});
	});

	test("with a personal key: the summary, and the values on the days woken up", async () => {
		const res = await upload(whoopZip(), bearer(WHOOP_KEY));
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({
			writer: "whoop",
			days: 3,
			from: "2026-11-02",
			to: "2026-11-04",
			readings: expect.any(Number),
			sleeps: 3,
			skipped: [{ reason: "nap (only main sleeps are nights)", count: 1 }],
		});

		const token = await idpToken(owner, ORIGIN);
		const trend = async (type: string) =>
			(await (
				await request(
					`/api/trends/${type}?startDate=2026-11-01&endDate=2026-11-04`,
					{ headers: bearer(token) },
				)
			).json()) as { date: string; value: number | null; unit: string }[];
		expect(
			(await trend("recovery_score")).map((p) => [p.date, p.value]),
		).toEqual([
			["2026-11-01", null],
			["2026-11-02", 81],
			["2026-11-03", 34],
			["2026-11-04", 66],
		]);
		expect((await trend("strain"))[2]).toMatchObject({ value: 14.2 });
		expect((await trend("hrv_last_night_avg"))[3]).toMatchObject({
			value: 71,
			unit: "ms",
		});

		// A night with its real window and totals, and no made-up timeline.
		const night = await (
			await request("/api/sleep/2026-11-04", { headers: bearer(token) })
		).json();
		expect(night).toMatchObject({
			date: "2026-11-04",
			start: Date.parse("2026-11-03T22:40:00Z"),
			end: Date.parse("2026-11-04T06:10:00Z"),
			localOffsetMs: 3_600_000,
			stages: [],
			totals: { light: 13_200, deep: 5_700, rem: 5_700, awake: 2_400 },
		});

		const integrations = (await (
			await request("/api/integrations", { headers: bearer(token) })
		).json()) as { vendor: string }[];
		expect(integrations.map((i) => i.vendor)).toEqual(["whoop"]);
	});

	test("the same export again, or a later one overlapping it: updated, never doubled", async () => {
		const before = await rowsOf(owner.sub);
		expect((await upload(whoopZip(), bearer(WHOOP_KEY))).status).toBe(200);

		// A later export: the 4th's recovery rescored, the rest the same.
		const later = {
			...whoopFiles,
			"physiological_cycles.csv": whoopFiles[
				"physiological_cycles.csv"
			].replace("UTC+01:00,66,", "UTC+01:00,67,"),
		};
		// Signed in this time (the web app), through the provider's token.
		const res = await upload(zip(later), bearer(await idpToken(owner, ORIGIN)));
		expect(res.status).toBe(200);

		const after = await rowsOf(owner.sub);
		expect(after.observations).toHaveLength(before.observations.length);
		expect(after.nights).toHaveLength(3);
		expect(after.integrations).toHaveLength(1);
		const { default: dayjs } = await import("dayjs");
		expect(
			after.observations.find(
				(o) =>
					o.type === "recovery_score" &&
					dayjs(o.observedAt).format("YYYY-MM-DD") === "2026-11-04",
			)?.value,
		).toBe(67);
	});

	test("a night Garmin already stored keeps Garmin's timeline", async () => {
		const both = { sub: "whoop-and-garmin", email: "g@example.com", name: "G" };
		const token = await idpToken(both, ORIGIN);
		const { db: d, schema } = await db();
		const stages = [
			{
				start: Date.parse("2026-11-03T23:00:00Z"),
				end: Date.parse("2026-11-04T06:00:00Z"),
				stage: "deep" as const,
			},
		];
		await d.insert(schema.sleepNights).values({
			date: "2026-11-04",
			startGmt: new Date("2026-11-03T23:00:00Z"),
			endGmt: new Date("2026-11-04T06:00:00Z"),
			localOffsetMs: 3_600_000,
			score: 81,
			quality: "GOOD",
			stages,
			userId: both.sub,
			integrationId: "garmin-integration",
		});
		const res = await upload(whoopZip(), bearer(token));
		expect(await res.json()).toMatchObject({
			sleeps: 2,
			skipped: expect.arrayContaining([
				{ reason: "night already stored from Garmin", count: 1 },
			]),
		});
		const night = await (
			await request("/api/sleep/2026-11-04", { headers: bearer(token) })
		).json();
		expect(night).toMatchObject({ score: 81, stages });
	});

	test("another member sees none of it", async () => {
		const token = await idpToken(stranger, ORIGIN);
		const get = (path: string) => request(path, { headers: bearer(token) });
		const recovery = (await (
			await get(
				"/api/trends/recovery_score?startDate=2026-11-01&endDate=2026-11-04",
			)
		).json()) as { value: number | null }[];
		expect(recovery.every((p) => p.value === null)).toBe(true);
		expect(await (await get("/api/trends")).json()).toEqual([]);
		expect((await get("/api/sleep/2026-11-04")).status).toBe(404);
		expect(await (await get("/api/integrations")).json()).toEqual([]);
		expect(await rowsOf(stranger.sub)).toEqual({
			observations: [],
			nights: [],
			integrations: [],
		});
	});

	test("removing WHOOP removes its days and nights", async () => {
		const token = await idpToken(owner, ORIGIN);
		const res = await request("/api/integrations/whoop", {
			method: "DELETE",
			headers: bearer(token),
		});
		expect(res.status).toBe(200);
		expect(await rowsOf(owner.sub)).toEqual({
			observations: [],
			nights: [],
			integrations: [],
		});
	});

	test("the cron's sync doesn't mistake WHOOP for Garmin", async () => {
		const { syncIntegration } = await import("../src/lib/sync.ts");
		expect(
			await syncIntegration(
				{
					id: "w",
					vendor: "whoop",
					userId: owner.sub,
				} as Parameters<typeof syncIntegration>[0],
				new Date(),
			),
		).toEqual({
			failure: {
				code: "unexpected",
				detail: "WHOOP is imported from an export, not synced",
			},
		});
	});
});

describe("what this install has set up (/api/instance)", () => {
	test("signed-out callers get nothing", async () => {
		expect((await request("/api/instance")).status).toBe(401);
	});

	test("each feature follows its configuration, never showing its values", async () => {
		const docs = await import("../src/lib/documents.ts");
		const get = async () => {
			const res = await request("/api/instance", {
				headers: bearer(await idpToken(member, ORIGIN)),
			});
			expect(res.status).toBe(200);
			return res.text();
		};

		// Withings and the garmin service set up, no reading service.
		const configured = await get();
		expect(JSON.parse(configured)).toEqual({
			withings: true,
			garmin: true,
			whoop: true,
			documentAi: false,
			version: pkg.version,
			updateCheck: false,
			doNotTrack: false,
			newVersion: null,
		});
		for (const value of [
			"withings-client",
			"withings-secret",
			"garmin-admin",
			"127.0.0.1",
			Bun.env.ENCRYPTION_KEY as string,
		])
			expect(configured).not.toContain(value);

		const secret = Bun.env.WITHINGS_CLIENT_SECRET;
		delete Bun.env.WITHINGS_CLIENT_SECRET;
		Bun.env.TILLIA_GARMIN = "off";
		docs.setReader(async () => {
			throw new Error("not called");
		});
		try {
			expect(JSON.parse(await get())).toEqual({
				withings: false,
				garmin: false,
				whoop: true,
				documentAi: true,
				version: pkg.version,
				updateCheck: false,
				doNotTrack: false,
				newVersion: null,
			});
		} finally {
			Bun.env.WITHINGS_CLIENT_SECRET = secret;
			delete Bun.env.TILLIA_GARMIN;
			docs.setReader(null);
		}
	});
});

/**
 * Records: documents a member uploads, read by a model (a stub here, no
 * network) into text and, for a lab report, blood results. What must hold:
 * only real PDFs and photos are kept, nothing doubtful is plotted without a
 * person accepting it, what a person typed or decided survives a re-read,
 * and nobody else ever reaches a member's documents, files or results.
 */
describe("records: documents and blood tests", () => {
	type Who = { sub: string; email: string; name: string };
	const ana = { sub: "records-ana", email: "ana@example.com", name: "Ana" };
	const ben = { sub: "records-ben", email: "ben@example.com", name: "Ben" };
	let docs: typeof import("../src/lib/documents.ts");
	let readings: Record<string, ReadDocument | Error>;
	type ReadDocument = import("../src/lib/document-reader.ts").ReadDocument;

	/** Reads by file name, like a model would read what's in the file. */
	const stub = async (file: { filename: string }) => {
		const r = readings[file.filename];
		if (!r) throw new Error(`no reading for ${file.filename}`);
		if (r instanceof Error) throw r;
		return r;
	};

	beforeAll(async () => {
		docs = await import("../src/lib/documents.ts");
		docs.setReader(stub, "stub-model");
		readings = {};
	});
	afterAll(() => docs.setReader(null));

	const enc = (s: string) => new TextEncoder().encode(s);
	let n = 0;
	/** A different file every call: the same bytes twice are a duplicate. */
	const pdf = () => enc(`%PDF-1.7\n${n++} ${Math.random()}\n%%EOF`);
	const headers = async (who: Who) => bearer(await idpToken(who, ORIGIN));
	const upload = async (
		who: Who,
		bytes: Uint8Array,
		name: string,
		fields: Record<string, string> = {},
	) => {
		const form = new FormData();
		form.set("file", new File([bytes], name, { type: "application/pdf" }));
		for (const [k, v] of Object.entries(fields)) form.set(k, v);
		return request("/api/documents", {
			method: "POST",
			headers: await headers(who),
			body: form,
		});
	};
	const json = async (who: Who, method: string, path: string, body?: unknown) =>
		request(path, {
			method,
			headers: {
				...(await headers(who)),
				...(body === undefined ? {} : { "Content-Type": "application/json" }),
			},
			body: body === undefined ? undefined : JSON.stringify(body),
		});
	type Detail = import("../src/lib/documents.ts").DocumentDetail;
	const detail = async (who: Who, id: string) =>
		(await (await json(who, "GET", `/api/documents/${id}`)).json()) as Detail;
	const uploaded = async (
		who: Who,
		name: string,
		reading: ReadDocument | Error,
		fields: Record<string, string> = {},
	) => {
		readings[name] = reading;
		const res = await upload(who, pdf(), name, fields);
		expect(res.status).toBe(201);
		const { id } = (await res.json()) as { id: string };
		await docs.idle();
		return detail(who, id);
	};
	const result = (
		label: string,
		value: number,
		unit: string | null,
		extra: Partial<ReadDocument["results"][number]> = {},
	): ReadDocument["results"][number] => ({
		label,
		value,
		unit,
		refLow: null,
		refHigh: null,
		flag: null,
		collectedAt: null,
		confidence: 0.95,
		marker: null,
		...extra,
	});
	const lab = (
		results: ReadDocument["results"],
		extra: Partial<ReadDocument> = {},
	): ReadDocument => ({
		kind: "lab",
		title: "Bilan sanguin – Synlab",
		documentDate: "2026-10-01",
		labName: "Synlab",
		text: "--- page 1 ---\nBilan sanguin",
		results,
		...extra,
	});

	/** An MCP tool call as `who`, its JSON answer. */
	const call = async (who: Who, name: string, args = {}) => {
		const res = await request("/mcp", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json, text/event-stream",
				...(await headers(who)),
			},
			body: JSON.stringify({
				jsonrpc: "2.0",
				id: 1,
				method: "tools/call",
				params: { name, arguments: args },
			}),
		});
		const raw = await res.text();
		const data = raw.startsWith("{")
			? raw
			: (raw.match(/^data: (.*)$/m)?.[1] ?? "null");
		const result = JSON.parse(data).result as {
			content: { text: string }[];
		};
		return JSON.parse(result.content[0]?.text ?? "null");
	};

	test("signed out: 401", async () => {
		expect((await request("/api/documents")).status).toBe(401);
		expect((await request("/api/labs/markers")).status).toBe(401);
	});

	test("PDF, JPEG, PNG and WebP are kept, recognised by their bytes", async () => {
		const files: [Uint8Array, string][] = [
			[pdf(), "application/pdf"],
			[new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, n++]), "image/jpeg"],
			[
				new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, n++]),
				"image/png",
			],
			[enc(`RIFF\x10\x00\x00\x00WEBPVP8 ${n++}`), "image/webp"],
		];
		for (const [bytes, mime] of files) {
			// Named as nothing in particular: the name decides nothing.
			const res = await upload(ana, bytes, "upload.bin");
			expect(res.status).toBe(201);
			const { id } = (await res.json()) as { id: string };
			await docs.idle();
			const d = await detail(ana, id);
			expect<string>(d.mime).toBe(mime);
			expect(d.size).toBe(bytes.byteLength);
		}
	});

	test("anything else is refused, whatever it is called", async () => {
		const exe = await upload(ana, enc("MZ\x90\x00 not a pdf"), "report.pdf");
		expect(exe.status).toBe(415);
		const html = await upload(
			ana,
			enc("<html><script>alert(1)</script></html>"),
			"bilan.pdf",
		);
		expect(html.status).toBe(415);
		const heic = await upload(
			ana,
			enc("\x00\x00\x00\x18ftypheic\x00\x00\x00\x00"),
			"IMG_0001.HEIC",
		);
		expect(heic.status).toBe(415);
		expect(((await heic.json()) as { error: string }).error).toContain("JPEG");

		const big = new Uint8Array(10 * 1024 * 1024 + 1);
		big.set(enc("%PDF-1.7"));
		expect((await upload(ana, big, "big.pdf")).status).toBe(413);

		const none = await request("/api/documents", {
			method: "POST",
			headers: await headers(ana),
			body: new FormData(),
		});
		expect(none.status).toBe(400);
	});

	test("the same file twice: 409 with the document already there", async () => {
		const bytes = pdf();
		readings["twice.pdf"] = lab([]);
		const first = (await (await upload(ana, bytes, "twice.pdf")).json()) as {
			id: string;
		};
		await docs.idle();
		const again = await upload(ana, bytes, "twice-renamed.pdf");
		expect(again.status).toBe(409);
		expect(await again.json()).toMatchObject({ id: first.id });
		// Someone else may upload the same file: it is theirs.
		expect((await upload(ben, bytes, "twice.pdf")).status).toBe(201);
		await docs.idle();
	});

	test("what waits in review is re-matched when the catalogue learns more", async () => {
		// A report read before the catalogue knew "V.G.M" and "% of white cells":
		// its rows sit in review with no marker (or the count's marker).
		readings["rematch.pdf"] = lab([
			result("V.G.M", 95, "fL"),
			result("Lymphocytes", 31, "%"),
			result("Mystère inconnu", 7, "x"),
		]);
		const { id } = (await (await upload(ana, pdf(), "rematch.pdf")).json()) as {
			id: string;
		};
		await docs.idle();
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { eq } = await import("drizzle-orm");
		const results = schema.labResults;
		db.update(results)
			.set({ markerKey: null, status: "pending" })
			.where(eq(results.documentId, id))
			.run();
		db.update(schema.documents)
			.set({ status: "needs-review" })
			.where(eq(schema.documents.id, id))
			.run();

		docs.rematchResults();

		const d = await detail(ana, id);
		const by = (label: string) => d.results.find((r) => r.label === label);
		expect(by("V.G.M")).toMatchObject({ markerKey: "mcv", status: "accepted" });
		// A share of the white cells, never filed under the count.
		expect(by("Lymphocytes")).toMatchObject({
			markerKey: "lymphocytes-pct",
			status: "accepted",
		});
		// Still unknown: it stays for a person, and so does the report.
		expect(by("Mystère inconnu")).toMatchObject({
			markerKey: null,
			status: "pending",
		});
		expect<string>(d.status).toBe("needs-review");
	});

	test("with no reading service, an upload waits, and is read once one is configured", async () => {
		docs.setReader(null);
		readings["waiting.pdf"] = lab([result("Ferritine", 80, "ng/mL")]);
		const res = await upload(ana, pdf(), "waiting.pdf");
		expect(res.status).toBe(201);
		const { id } = (await res.json()) as { id: string };
		const waiting = await detail(ana, id);
		expect(waiting.status).toBe("uploaded");
		expect(waiting.error).toBe("No reading service is configured");
		expect((await json(ana, "POST", `/api/documents/${id}/retry`)).status).toBe(
			409,
		);

		// The next start, with AI_BASE_URL set.
		docs.setReader(stub, "stub-model");
		docs.resumeReading();
		await docs.idle();
		const read = await detail(ana, id);
		expect(read.status).toBe("done");
		expect(read.error).toBeNull();
		expect(read.model).toBe("stub-model");
	});

	let reviewed: Detail;
	test("only sure, known, convertible, dated results count without review", async () => {
		const d = await uploaded(
			ana,
			"bilan-oct.pdf",
			lab([
				// Sure, known, g/L converts, dated by the document: counts.
				result("LDL Cholestérol", 1.3, "g/L", { refHigh: 1.6 }),
				// Known but the model was unsure of it.
				result("Glycémie à jeun", 0.92, "g/L", {
					confidence: 0.6,
					refLow: 0.7,
					refHigh: 1.1,
				}),
				// Not a marker we know.
				result("Facteur mystère", 5, "U"),
				// A share of the white cells is its own marker, not the count.
				result("Polynucléaires neutrophiles", 55, "%", {
					collectedAt: "2026-09-30",
				}),
			]),
			// What she typed at upload wins over what the model reads.
			{ title: "My October bloods" },
		);
		expect(d.status).toBe("needs-review");
		expect(d.title).toBe("My October bloods");
		expect(d.kind).toBe("lab");
		expect(d.labName).toBe("Synlab");
		expect(d.documentDate).toBe("2026-10-01");
		expect(d.text).toContain("Bilan sanguin");
		expect(d.resultCount).toBe(4);
		expect(d.pendingCount).toBe(2);
		// The list counts them too: Home and the Documents page read the list.
		const listed = (await (
			await json(ana, "GET", "/api/documents")
		).json()) as {
			id: string;
			resultCount: number;
			pendingCount: number;
		}[];
		expect(listed.find((x) => x.id === d.id)).toMatchObject({
			resultCount: 4,
			pendingCount: 2,
		});
		const by = (label: string) => d.results.find((r) => r.label === label);
		expect(by("LDL Cholestérol")).toMatchObject({
			markerKey: "ldl-cholesterol",
			status: "accepted",
			collectedAt: "2026-10-01",
			flag: "normal",
		});
		expect(by("Glycémie à jeun")).toMatchObject({
			markerKey: "glucose",
			status: "pending",
		});
		expect(by("Facteur mystère")).toMatchObject({
			markerKey: null,
			status: "pending",
		});
		expect(by("Polynucléaires neutrophiles")).toMatchObject({
			markerKey: "neutrophils-pct",
			status: "accepted",
			collectedAt: "2026-09-30",
		});

		// "Accept all" takes what has a marker and a date; the unknown stays.
		const accepted = (await (
			await json(ana, "POST", `/api/documents/${d.id}/accept`)
		).json()) as Detail;
		expect(accepted.status).toBe("needs-review");
		expect(accepted.pendingCount).toBe(1);

		// Mapping the last one and accepting it settles the document.
		const mystery = by("Facteur mystère");
		const patched = await json(
			ana,
			"PATCH",
			`/api/documents/results/${mystery?.id}`,
			{ markerKey: "ferritin", unit: "ng/mL", status: "accepted" },
		);
		expect(patched.status).toBe(200);
		expect(await patched.json()).toMatchObject({
			markerKey: "ferritin",
			status: "accepted",
		});
		reviewed = await detail(ana, d.id);
		expect(reviewed.status).toBe("done");
		expect(reviewed.pendingCount).toBe(0);

		const bad = await json(
			ana,
			"PATCH",
			`/api/documents/results/${mystery?.id}`,
			{ markerKey: "not-a-marker" },
		);
		expect(bad.status).toBe(400);
	});

	test("a re-read keeps every result a person touched", async () => {
		readings["bilan-oct.pdf"] = lab(
			[
				result("LDL Cholestérol", 1.3, "g/L", { refHigh: 1.6 }),
				result("Glycémie à jeun", 9.2, "g/L", { confidence: 0.6 }),
				result("Facteur mystère", 5, "U"),
				result("Polynucléaires neutrophiles", 55, "%"),
			],
			{ title: "Something else", labName: "Another lab" },
		);
		const retry = await json(
			ana,
			"POST",
			`/api/documents/${reviewed.id}/retry`,
		);
		expect(retry.status).toBe(200);
		await docs.idle();
		const d = await detail(ana, reviewed.id);
		expect(d.title).toBe("My October bloods");
		expect(d.labName).toBe("Synlab");
		expect(d.resultCount).toBe(4);
		expect(d.results.find((r) => r.label === "Glycémie à jeun")?.value).toBe(
			0.92,
		);
		expect(
			d.results.find((r) => r.label === "Facteur mystère")?.markerKey,
		).toBe("ferritin");
	});

	test("a lab report the model found nothing in waits for a person", async () => {
		const d = await uploaded(ana, "empty-lab.pdf", lab([]));
		expect(d.status).toBe("needs-review");
		const looked = (await (
			await json(ana, "POST", `/api/documents/${d.id}/accept`)
		).json()) as Detail;
		expect(looked.status).toBe("done");
	});

	test("a failed reading keeps the file and can be retried", async () => {
		const d = await uploaded(
			ana,
			"flaky.pdf",
			new Error("The reading service is busy: try again later"),
		);
		expect(d.status).toBe("failed");
		expect(d.error).toContain("try again later");
		readings["flaky.pdf"] = {
			kind: "prescription",
			title: "Ordonnance",
			documentDate: "2026-11-02",
			labName: null,
			text: "Paracétamol 1 g",
			results: [],
		};
		expect(
			(await json(ana, "POST", `/api/documents/${d.id}/retry`)).status,
		).toBe(200);
		await docs.idle();
		const again = await detail(ana, d.id);
		expect(again).toMatchObject({
			status: "done",
			error: null,
			kind: "prescription",
			title: "Ordonnance",
		});
	});

	test("markers: accepted results only, converted, flagged by the lab's range", async () => {
		// A later report in mg/dL, above its printed "< 160": high, though the
		// model saw no mark. Plus a sure result in a unit nothing converts.
		await uploaded(
			ana,
			"bilan-nov.pdf",
			lab(
				[
					result("Cholestérol LDL", 190, "mg/dL", {
						refHigh: 160,
						collectedAt: "2026-11-01",
					}),
					result("Ferritine", 80, "furlongs", { collectedAt: "2026-11-01" }),
				],
				{ documentDate: "2026-11-03" },
			),
		);
		const res = await json(ana, "GET", "/api/labs/markers");
		const markers =
			(await res.json()) as import("../src/lib/documents.ts").MarkerOverview[];
		const ldl = markers.find((m) => m.key === "ldl-cholesterol");
		expect(ldl).toMatchObject({
			unit: "mmol/L",
			count: 2,
			previous: 3.362,
			latest: { value: 4.913, collectedAt: "2026-11-01", flag: "high" },
			refLow: null,
			refHigh: 4.138,
		});
		expect(ldl?.points.map((p) => p.collectedAt)).toEqual([
			"2026-10-01",
			"2026-11-01",
		]);
		// Accepted g/L glucose is there in mmol/L; the ferritin in furlongs
		// (still pending, and unconvertible) is not plotted.
		expect(markers.find((m) => m.key === "glucose")?.latest.value).toBe(5.107);
		expect(markers.find((m) => m.key === "neutrophils")).toBeUndefined();
		// Ferritin: the waiting upload's 80 ng/mL and the result she mapped
		// (5 ng/mL), not the 80 "furlongs".
		expect(
			markers.find((m) => m.key === "ferritin")?.points.map((p) => p.value),
		).toEqual([80, 5]);
		// Outside the range first.
		expect(markers[0]?.key).toBe("ldl-cholesterol");

		const series = (await (
			await json(ana, "GET", "/api/labs/markers/ldl-cholesterol")
		).json()) as import("../src/lib/documents.ts").MarkerSeries;
		expect(series.points.at(-1)).toMatchObject({
			value: 4.913,
			originalValue: 190,
			originalUnit: "mg/dL",
			label: "Cholestérol LDL",
			flag: "high",
		});
		expect(
			(await json(ana, "GET", "/api/labs/markers/not-a-marker")).status,
		).toBe(404);
		const empty = await json(ana, "GET", "/api/labs/markers/tsh");
		expect(await empty.json()).toMatchObject({ key: "tsh", points: [] });

		const summary = await (await json(ana, "GET", "/api/labs/summary")).json();
		expect(summary).toMatchObject({ outsideRange: 1 });
		expect((summary as { needsReview: number }).needsReview).toBeGreaterThan(0);

		const catalogue = (await (
			await json(ana, "GET", "/api/labs/catalogue")
		).json()) as { key: string }[];
		expect(catalogue.map((m) => m.key)).toContain("vitamin-d");
	});

	test("the list: newest first, searchable, by kind", async () => {
		const list = async (query = "") =>
			(await (
				await json(ana, "GET", `/api/documents${query}`)
			).json()) as import("../src/lib/documents.ts").DocumentSummary[];
		const all = await list();
		const dates = all.map((d) => d.documentDate ?? d.createdAt.slice(0, 10));
		expect(dates).toEqual([...dates].sort().reverse());
		expect((await list("?q=paracétamol")).map((d) => d.title)).toEqual([
			"Ordonnance",
		]);
		expect((await list("?q=OCTOBER")).map((d) => d.title)).toEqual([
			"My October bloods",
		]);
		// `%` is a percent sign, not "anything".
		expect(await list("?q=%25")).toEqual([]);
		expect(
			(await list("?kind=prescription")).every(
				(d) => d.kind === "prescription",
			),
		).toBe(true);
	});

	test("the file is served as it was uploaded, never as a page", async () => {
		const bytes = pdf();
		readings["served.pdf"] = lab([]);
		const { id } = (await (await upload(ana, bytes, "served.pdf")).json()) as {
			id: string;
		};
		await docs.idle();
		const res = await json(ana, "GET", `/api/documents/${id}/file`);
		expect(res.status).toBe(200);
		expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
		expect(res.headers.get("content-type")).toBe("application/pdf");
		expect(res.headers.get("content-disposition")).toStartWith("inline");
		expect(res.headers.get("x-content-type-options")).toBe("nosniff");
		// A PDF can't be sandboxed (Chromium's viewer refuses it); a photo is.
		expect(res.headers.get("content-security-policy")).toBe(
			"default-src 'none'",
		);
		expect(res.headers.get("cache-control")).toStartWith("private");
	});

	test("one member never reaches another's documents, files or results", async () => {
		const { id } = reviewed;
		const resultId = reviewed.results[0]?.id;
		for (const [method, path, body] of [
			["GET", `/api/documents/${id}`],
			["GET", `/api/documents/${id}/file`],
			["PATCH", `/api/documents/${id}`, { title: "mine now" }],
			["POST", `/api/documents/${id}/retry`],
			["POST", `/api/documents/${id}/accept`],
			["PATCH", `/api/documents/results/${resultId}`, { status: "rejected" }],
			["DELETE", `/api/documents/results/${resultId}`],
			["DELETE", `/api/documents/${id}`],
		] as [string, string, unknown?][]) {
			const res = await json(ben, method, path, body);
			expect(`${method} ${path} ${res.status}`).toBe(`${method} ${path} 404`);
		}
		const theirs = (await (
			await json(ben, "GET", "/api/documents")
		).json()) as { id: string }[];
		expect(theirs.map((d) => d.id)).not.toContain(id);
		expect(await (await json(ben, "GET", "/api/labs/markers")).json()).toEqual(
			[],
		);
		expect(
			await (
				await json(ben, "GET", "/api/labs/markers/ldl-cholesterol")
			).json(),
		).toMatchObject({ points: [] });
		// And it is all still hers.
		expect((await detail(ana, id)).title).toBe("My October bloods");
	});

	test("deleting a document removes its file and its results", async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { eq } = await import("drizzle-orm");
		const d = await uploaded(
			ana,
			"to-delete.pdf",
			lab([result("TSH", 2.1, "mUI/L", { collectedAt: "2026-08-01" })]),
		);
		const [row] = await db
			.select({ filePath: schema.documents.filePath })
			.from(schema.documents)
			.where(eq(schema.documents.id, d.id));
		const path = join(dir, row?.filePath ?? "missing");
		expect(path).toStartWith(join(dir, "documents", ana.sub));
		expect(await Bun.file(path).exists()).toBe(true);

		const res = await json(ana, "DELETE", `/api/documents/${d.id}`);
		expect(await res.json()).toEqual({ deleted: true });
		expect(await Bun.file(path).exists()).toBe(false);
		expect(
			await db
				.select()
				.from(schema.labResults)
				.where(eq(schema.labResults.documentId, d.id)),
		).toEqual([]);
		expect((await json(ana, "GET", `/api/documents/${d.id}`)).status).toBe(404);
	});

	// --- When the catalogue doesn't know a result ---
	// The alias match stays first; then the model's own catalogue key, held to
	// the same unit check; a name the model made up is only ever a suggestion
	// until a person confirms it, and then that person's marker.

	type Result = import("../src/lib/documents.ts").LabResult;
	let ladder: Detail;
	const row = (d: Detail, label: string) => {
		const r = d.results.find((x) => x.label === label);
		if (!r) throw new Error(`no result ${label}`);
		return r;
	};
	const patch = async (who: Who, id: string, body: unknown) =>
		json(who, "PATCH", `/api/documents/results/${id}`, body);

	test("unmatched labels: the model's catalogue key if its unit converts, else only a suggestion", async () => {
		ladder = await uploaded(
			ana,
			"ladder.pdf",
			lab([
				// The model said HDL; the label says LDL: the label wins.
				result("LDL Cholestérol", 1.2, "g/L", {
					marker: "hdl-cholesterol",
					collectedAt: "2026-06-01",
				}),
				// No alias, a catalogue key and a unit that converts: counts.
				result("Réserves en fer (ferr.)", 70, "ng/mL", {
					marker: "ferritin",
					collectedAt: "2026-06-01",
				}),
				// The same key, but the unit doesn't convert: that is the doubt.
				result("Réserves en fer (bis)", 70, "furlongs", {
					marker: "ferritin",
					collectedAt: "2026-06-01",
				}),
				// Not in the catalogue: suggested, never tracked by itself.
				result("Lipase", 40, "U/L", {
					marker: "Lipase",
					collectedAt: "2026-06-01",
				}),
				// Not an analyte: nothing to suggest.
				result("Score de risque", 3, null, { marker: null }),
			]),
		);
		expect(ladder.status).toBe("needs-review");
		expect(row(ladder, "LDL Cholestérol")).toMatchObject({
			markerKey: "ldl-cholesterol",
			status: "accepted",
		});
		expect(row(ladder, "Réserves en fer (ferr.)")).toMatchObject({
			markerKey: "ferritin",
			status: "accepted",
			suggestedMarker: null,
		});
		expect(row(ladder, "Réserves en fer (bis)")).toMatchObject({
			markerKey: "ferritin",
			status: "pending",
		});
		expect(row(ladder, "Lipase")).toMatchObject({
			markerKey: null,
			suggestedMarker: "Lipase",
			status: "pending",
		});
		expect(row(ladder, "Score de risque")).toMatchObject({
			markerKey: null,
			suggestedMarker: null,
			status: "pending",
		});

		// "Accept all" takes what is mapped: never the suggestion.
		const all = (await (
			await json(ana, "POST", `/api/documents/${ladder.id}/accept`)
		).json()) as Detail;
		expect(row(all, "Lipase")).toMatchObject({
			markerKey: null,
			status: "pending",
		});
		const catalogue = (await (
			await json(ana, "GET", "/api/labs/catalogue")
		).json()) as { key: string }[];
		expect(catalogue.some((m) => m.key.startsWith("x-"))).toBe(false);
	});

	test("a person confirms a suggested name: it becomes their marker", async () => {
		const res = await patch(ana, row(ladder, "Lipase").id, {
			markerName: "Lipase",
			status: "accepted",
		});
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({
			markerKey: "x-lipase",
			suggestedMarker: null,
			status: "accepted",
		});
		const catalogue = (await (
			await json(ana, "GET", "/api/labs/catalogue")
		).json()) as { key: string; name: string; unit: string; custom?: true }[];
		expect(catalogue.find((m) => m.key === "x-lipase")).toEqual({
			key: "x-lipase",
			name: "Lipase",
			unit: "U/L",
			custom: true,
		});
		// The catalogue first, her own after.
		expect(catalogue.at(-1)?.key).toBe("x-lipase");
	});

	test("a later reading of a confirmed name is that marker, under the usual rule; another name isn't", async () => {
		const d = await uploaded(
			ana,
			"ladder-2.pdf",
			lab([
				// The same name in other words of case: the same marker, and sure,
				// with a unit and a date: it counts.
				result("Lipasémie", 55, "U/L", {
					marker: "lipase",
					collectedAt: "2026-07-01",
				}),
				// Unsure: mapped, but waits.
				result("Lipase pancréatique", 60, "U/L", {
					marker: "Lipase",
					confidence: 0.6,
					collectedAt: "2026-07-01",
				}),
				// No unit: nothing to plot it in without a person.
				result("Lipase sans unité", 61, null, {
					marker: "Lipase",
					collectedAt: "2026-07-01",
				}),
				// Nobody confirmed this one.
				result("Amylase", 70, "U/L", {
					marker: "Amylase",
					collectedAt: "2026-07-01",
				}),
			]),
		);
		expect(row(d, "Lipasémie")).toMatchObject({
			markerKey: "x-lipase",
			status: "accepted",
		});
		expect(row(d, "Lipase pancréatique")).toMatchObject({
			markerKey: "x-lipase",
			status: "pending",
		});
		expect(row(d, "Lipase sans unité")).toMatchObject({
			markerKey: "x-lipase",
			status: "pending",
		});
		expect(row(d, "Amylase")).toMatchObject({
			markerKey: null,
			suggestedMarker: "Amylase",
			status: "pending",
		});

		// Confirming a name already tracked, spelt otherwise, keeps its name.
		const again = await patch(ana, row(d, "Amylase").id, {
			markerName: "LIPASE",
		});
		expect(((await again.json()) as Result).markerKey).toBe("x-lipase");
		const catalogue = (await (
			await json(ana, "GET", "/api/labs/catalogue")
		).json()) as { key: string; name: string }[];
		expect(catalogue.filter((m) => m.key === "x-lipase")).toEqual([
			expect.objectContaining({ name: "Lipase" }),
		]);
		// And back: unmapped, the reader's suggestion is offered again.
		const back = await patch(ana, row(d, "Amylase").id, { markerKey: null });
		expect(await back.json()).toMatchObject({
			markerKey: null,
			suggestedMarker: "Amylase",
		});
	});

	test("a marker's name: slugged, never empty, never with a key, never someone else's", async () => {
		const score = row(ladder, "Score de risque").id;
		const named = await patch(ana, score, {
			markerName: "  Élastase fécale!  ",
		});
		expect(named.status).toBe(200);
		expect(((await named.json()) as Result).markerKey).toBe(
			"x-elastase-fecale",
		);
		const catalogue = (await (
			await json(ana, "GET", "/api/labs/catalogue")
		).json()) as { key: string; name: string }[];
		expect(catalogue.find((m) => m.key === "x-elastase-fecale")?.name).toBe(
			"Élastase fécale!",
		);
		// Her own key works as a markerKey too.
		const byKey = await patch(ana, score, { markerKey: "x-lipase" });
		expect(((await byKey.json()) as Result).markerKey).toBe("x-lipase");

		for (const body of [
			{ markerName: "—" },
			{ markerName: "" },
			{ markerName: "a".repeat(101) },
			{ markerName: "Lipase", markerKey: "ferritin" },
			{ markerKey: "x-nobody-has-this" },
		]) {
			const res = await patch(ana, score, body);
			expect(`${JSON.stringify(body)} ${res.status}`).toBe(
				`${JSON.stringify(body)} 400`,
			);
		}
		await patch(ana, score, { markerKey: null });

		// Ben's reports: Ana's confirmation is hers, so his Lipase is only a
		// suggestion, and her key is unknown to him.
		const his = await uploaded(
			ben,
			"ben-lipase.pdf",
			lab([
				result("Lipase", 33, "U/L", {
					marker: "Lipase",
					collectedAt: "2026-06-02",
				}),
			]),
		);
		const lipase = row(his, "Lipase");
		expect(lipase).toMatchObject({
			markerKey: null,
			suggestedMarker: "Lipase",
			status: "pending",
		});
		expect(
			(await patch(ben, lipase.id, { markerKey: "x-lipase" })).status,
		).toBe(400);
		const theirs = (await (
			await json(ben, "GET", "/api/labs/catalogue")
		).json()) as { key: string }[];
		expect(theirs.some((m) => m.key.startsWith("x-"))).toBe(false);
		expect((await json(ben, "GET", "/api/labs/markers/x-lipase")).status).toBe(
			404,
		);
	});

	test("a member's own marker plots one unit, its most frequent (a tie: the latest), and lists the rest", async () => {
		type Series = import("../src/lib/documents.ts").MarkerSeries;
		const series = async () =>
			(await (
				await json(ana, "GET", "/api/labs/markers/x-lipase")
			).json()) as Series;
		await uploaded(
			ana,
			"ladder-3.pdf",
			lab([
				result("Lipase", 0.9, "µkat/L", {
					marker: "Lipase",
					collectedAt: "2026-08-01",
				}),
			]),
		);
		// U/L twice, µkat/L once: U/L is plotted, the other only listed.
		let s = await series();
		expect(s).toMatchObject({ key: "x-lipase", name: "Lipase", unit: "U/L" });
		expect(s.points.map((p) => p.value)).toEqual([40, 55]);
		expect(s.excluded).toEqual([
			expect.objectContaining({
				collectedAt: "2026-08-01",
				value: 0.9,
				unit: "µkat/L",
			}),
		]);

		const latest = await uploaded(
			ana,
			"ladder-4.pdf",
			lab([
				result("Lipase", 1.1, "µkat/L", {
					marker: "Lipase",
					refHigh: 1,
					collectedAt: "2026-09-01",
				}),
			]),
		);
		// Two each: the latest reading's unit wins, flagged by its own range.
		s = await series();
		expect(s.unit).toBe("µkat/L");
		expect(s.points.map((p) => p.value)).toEqual([0.9, 1.1]);
		expect(s.points.at(-1)).toMatchObject({
			flag: "high",
			documentId: latest.id,
		});
		expect(s.excluded.map((p) => p.value)).toEqual([40, 55]);

		const markers = (await (
			await json(ana, "GET", "/api/labs/markers")
		).json()) as import("../src/lib/documents.ts").MarkerOverview[];
		expect(markers.find((m) => m.key === "x-lipase")).toMatchObject({
			name: "Lipase",
			unit: "µkat/L",
			count: 2,
			latest: { value: 1.1, flag: "high" },
			refHigh: 1,
		});
		// A catalogue marker converts instead: nothing is ever excluded.
		const ldl = (await (
			await json(ana, "GET", "/api/labs/markers/ldl-cholesterol")
		).json()) as Series;
		expect(ldl.excluded).toEqual([]);

		const mcp = await call(ana, "get_lab_results", { markers: ["x-lipase"] });
		expect(mcp.markers[0]).toMatchObject({ name: "Lipase", unit: "µkat/L" });
		expect(mcp.markers[0].points).toHaveLength(2);
		// The readings left out are said, not silently dropped.
		expect(mcp.markers[0].notIncluded).toContain("2 reading(s)");
	});

	test("read again: what a person reviewed stays, the rest is read anew", async () => {
		readings["ladder.pdf"] = lab([
			result("Lipase", 41, "U/L", {
				marker: "Lipase",
				collectedAt: "2026-06-01",
			}),
			result("Réserves en fer (ferr.)", 75, "ng/mL", {
				marker: "ferritin",
				collectedAt: "2026-06-01",
			}),
		]);
		const retry = await json(ana, "POST", `/api/documents/${ladder.id}/retry`);
		expect(retry.status).toBe(200);
		await docs.idle();
		const d = await detail(ana, ladder.id);
		// Her confirmed Lipase, the Score she mapped and unmapped and what
		// "Accept all" took stay as she left them; the rest is the new reading.
		expect(row(d, "Lipase")).toMatchObject({
			value: 40,
			markerKey: "x-lipase",
			status: "accepted",
		});
		expect(d.results.filter((r) => r.label === "Lipase")).toHaveLength(1);
		// Accepted without a person: replaced by the new reading (and accepted
		// again by the same rule).
		expect(row(d, "Réserves en fer (ferr.)")).toMatchObject({
			value: 75,
			status: "accepted",
		});
		expect(d.status).toBe("needs-review");
	});

	test("MCP: lab results are the caller's, with the range wording and no advice", async () => {
		const mine = await call(ana, "get_lab_results", {
			markers: ["ldl-cholesterol"],
		});
		expect(mine.note).toContain("not medical advice");
		expect(mine.markers[0].points.at(-1)).toMatchObject({
			value: 4.913,
			range: "above the lab's reference range",
		});
		expect(
			(await call(ben, "get_lab_results", { markers: ["ldl-cholesterol"] }))
				.markers,
		).toEqual([]);

		const listed = await call(ana, "list_documents", { q: "october" });
		expect(listed.documents.map((d: { title: string }) => d.title)).toEqual([
			"My October bloods",
		]);
		const read = await call(ana, "read_document", { id: reviewed.id });
		expect(read.text).toContain("Bilan sanguin");
		expect(read.results).toHaveLength(4);
	});

	/** A JSON-RPC request to /mcp as `who`: the whole result, errors included. */
	const mcpRaw = async (
		who: Who,
		method: string,
		params: Record<string, unknown>,
	) => {
		const res = await request("/mcp", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json, text/event-stream",
				...(await headers(who)),
			},
			body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
		});
		const raw = await res.text();
		const data = raw.startsWith("{")
			? raw
			: (raw.match(/^data: (.*)$/m)?.[1] ?? "null");
		return JSON.parse(data) as {
			result?: Record<string, unknown>;
			error?: { message: string };
		};
	};

	test("MCP: the lab summary is the caller's markers, without their history", async () => {
		const summary = await call(ana, "get_lab_summary");
		expect(summary.note).toContain("not medical advice");
		const ldl = summary.markers.find(
			(m: { key: string }) => m.key === "ldl-cholesterol",
		);
		expect(ldl.latest).toMatchObject({
			range: "above the lab's reference range",
		});
		expect(ldl.points).toBeUndefined();
		expect((await call(ben, "get_lab_summary")).markers).toEqual([]);
	});

	// The old tool cut a long document off at 50,000 characters, leaving the
	// rest unreachable: pages must add up to the whole text.
	test("MCP: a document's text reads in pages that add up to the whole", async () => {
		const first = await call(ana, "read_document", {
			id: reviewed.id,
			maxChars: 10,
		});
		// More than one page, or the loop below proves nothing.
		expect(first.nextOffset).not.toBeNull();
		let text = first.text as string;
		let next = first.nextOffset as number | null;
		while (next !== null) {
			const page = await call(ana, "read_document", {
				id: reviewed.id,
				offset: next,
				maxChars: 10,
			});
			text += page.text;
			next = page.nextOffset;
		}
		expect(text.length).toBe(first.textLength);
		const whole = await call(ana, "read_document", {
			id: reviewed.id,
			maxChars: 50_000,
		});
		expect(text).toBe(whole.text);

		const theirs = await mcpRaw(ben, "tools/call", {
			name: "read_document",
			arguments: { id: reviewed.id },
		});
		expect(theirs.result?.isError).toBe(true);
	});

	test("MCP: documents are resources only to their owner", async () => {
		const uri = `tillia://documents/${reviewed.id}`;
		const listed = await mcpRaw(ana, "tools/call", {
			name: "list_documents",
			arguments: { q: "october" },
		});
		expect(listed.result?.content).toContainEqual(
			expect.objectContaining({ type: "resource_link", uri }),
		);
		const read = await mcpRaw(ana, "resources/read", { uri });
		expect(JSON.stringify(read.result)).toContain("Bilan sanguin");

		const theirList = await mcpRaw(ben, "resources/list", {});
		expect(JSON.stringify(theirList.result)).not.toContain(reviewed.id);
		const theirRead = await mcpRaw(ben, "resources/read", { uri });
		expect(theirRead.result).toBeUndefined();
		expect(JSON.stringify(theirRead)).not.toContain("Bilan sanguin");
	});

	test("a value printed in two units, or reprinted as history, is no change of its own", async () => {
		const cleo = {
			sub: "records-cleo",
			email: "cleo@example.com",
			name: "Cleo",
		};
		// June: ALT 21. November: glucose in both units, and ALT 30 with June's
		// 21 reprinted under "Antériorités".
		await uploaded(
			cleo,
			"cleo-june.pdf",
			lab(
				[
					result("ALAT", 21, "U/L", { collectedAt: "2026-06-21" }),
					result("Glycémie", 0.85, "g/L", { collectedAt: "2026-06-21" }),
				],
				{ documentDate: "2026-06-22" },
			),
		);
		await uploaded(
			cleo,
			"cleo-nov.pdf",
			lab(
				[
					result("ALAT", 30, "U/L", { collectedAt: "2026-11-21" }),
					result("ALAT", 21, "U/L", { collectedAt: "2026-06-21" }),
					result("Glycémie", 0.95, "g/L", { collectedAt: "2026-11-21" }),
					result("Glycémie", 5.27, "mmol/L", { collectedAt: "2026-11-21" }),
				],
				{ documentDate: "2026-11-24" },
			),
		);
		const markers = (await (
			await json(cleo, "GET", "/api/labs/markers")
		).json()) as import("../src/lib/documents.ts").MarkerOverview[];
		const alt = markers.find((m) => m.key === "alt");
		// June's ALT once, from June's own report, and the change is vs June.
		expect(alt).toMatchObject({ count: 2, previous: 21 });
		// Glucose is compared with June, not with November in the other unit,
		// which would say "no change".
		const glucose = markers.find((m) => m.key === "glucose");
		expect(glucose?.previous).toBe(4.718);
		const series = (await (
			await json(cleo, "GET", "/api/labs/markers/alt")
		).json()) as import("../src/lib/documents.ts").MarkerSeries;
		const june = await (await json(cleo, "GET", "/api/documents")).json();
		const juneId = (june as { id: string; documentDate: string }[]).find(
			(d) => d.documentDate === "2026-06-22",
		)?.id;
		expect(series.points[0]?.documentId).toBe(juneId);
	});

	test("a value printed in two units shows the lab's number in the marker's unit, not a conversion", async () => {
		const dan = { sub: "records-dan", email: "dan@example.com", name: "Dan" };
		// As Biogroup prints it: µmol/L first, then mg/L, whose conversion is
		// 103.5, a rounding off what the lab measured.
		await uploaded(
			dan,
			"dan-nov.pdf",
			lab([
				result("Créatinine", 103.1, "µmol/L", { collectedAt: "2026-11-21" }),
				result("Créatinine", 11.7, "mg/L", { collectedAt: "2026-11-21" }),
			]),
		);
		const markers = (await (
			await json(dan, "GET", "/api/labs/markers")
		).json()) as import("../src/lib/documents.ts").MarkerOverview[];
		expect(markers.find((m) => m.key === "creatinine")).toMatchObject({
			count: 2,
			latest: { value: 103.1 },
		});
	});
});

/** The `name=value` of the cookie `name` a response sets, if it sets one. */
const cookieFrom = (res: Response, name: string) =>
	res.headers
		.getSetCookie()
		.find((c) => c.startsWith(`${name}=`))
		?.split(";")[0];

/** Signs `user` in through the provider, as a browser would; the session cookie. */
async function signInWithProvider(user: {
	sub: string;
	email: string;
	name: string;
}) {
	fake.user = user;
	const start = await request("/auth/login?returnTo=%2Frecords");
	expect(start.status).toBe(302);
	const loginCookie = cookieFrom(start, "__Host-tillia_oidc") ?? "";
	const atProvider = await fetch(start.headers.get("location") ?? "", {
		redirect: "manual",
	});
	const callback = new URL(atProvider.headers.get("location") ?? "");
	const done = await request(callback.pathname + callback.search, {
		headers: { cookie: loginCookie },
	});
	expect(done.status).toBe(302);
	expect(done.headers.get("location")).toBe("/records");
	return {
		cookie: cookieFrom(done, "__Host-tillia_session") ?? "",
		response: done,
	};
}

describe("signing in through the OIDC provider", () => {
	test("the provider is asked with PKCE S256 and a nonce, and nothing provider-specific", async () => {
		fake.authorizeRequests.length = 0;
		await signInWithProvider(member);
		const q = fake.authorizeRequests[0];
		expect(q?.get("code_challenge_method")).toBe("S256");
		expect(q?.get("nonce")).toBeTruthy();
		expect(q?.get("redirect_uri")).toBe(`${ORIGIN}/auth/callback`);
		expect(q?.get("scope")).toBe("openid profile email");
		expect(q?.has("resource")).toBe(false);
	});

	// Keyed by `sub`, a member stays the same person across sign-ins (and an
	// install that already keys users by the provider's id carries over).
	test("a first sign-in makes the users row with the provider's sub as its id", async () => {
		const grace = {
			sub: "provider-sub-grace",
			email: "grace@example.com",
			name: "Grace Hopper",
		};
		const { cookie, response } = await signInWithProvider(grace);
		// HttpOnly, Lax, and __Host- over https: the session can't be read by
		// a script or sent by another site's form.
		const set = response.headers
			.getSetCookie()
			.find((c) => c.startsWith("__Host-tillia_session="));
		expect(set).toContain("HttpOnly");
		expect(set).toContain("Secure");
		expect(set).toContain("SameSite=Lax");
		const me = await request("/auth/me", { headers: { cookie } });
		expect(await me.json()).toEqual({
			id: grace.sub,
			email: grace.email,
			name: grace.name,
			owner: false,
		});
	});

	test("a callback without this browser's sign-in is refused", async () => {
		const res = await request("/auth/callback?code=x&state=y");
		expect(res.status).toBe(400);
		expect(cookieFrom(res, "__Host-tillia_session")).toBeUndefined();
	});

	test("signing out ends the session", async () => {
		const { cookie } = await signInWithProvider(member);
		const out = await request("/auth/logout", {
			method: "POST",
			headers: { cookie, origin: ORIGIN },
		});
		expect(out.status).toBe(204);
		expect((await request("/auth/me", { headers: { cookie } })).status).toBe(
			401,
		);
	});

	// The provider decides who comes in: tillia has no passwords, invites
	// or members to manage in this mode.
	test("no password sign-in, invites or members", async () => {
		const { cookie } = await signInWithProvider(member);
		expect(await (await request("/auth/config")).json()).toEqual({
			mode: "oidc",
			name: "SSO",
		});
		const login = await request("/auth/login", {
			method: "POST",
			headers: { origin: ORIGIN, "Content-Type": "application/json" },
			body: JSON.stringify({
				email: member.email,
				password: "anything-at-all",
			}),
		});
		expect(login.status).toBe(404);
		expect(
			(await request("/api/members", { headers: { cookie } })).status,
		).toBe(403);
		expect((await request("/auth/invites/whatever")).status).toBe(404);
	});
});

describe("MCP clients sign in through tillia's own OAuth", () => {
	test("the metadata an MCP client discovers", async () => {
		const resource = await (
			await request("/.well-known/oauth-protected-resource")
		).json();
		expect(resource).toMatchObject({
			resource: ORIGIN,
			authorization_servers: [ORIGIN],
		});
		const server = await (
			await request("/.well-known/oauth-authorization-server")
		).json();
		expect(server).toMatchObject({
			issuer: ORIGIN,
			authorization_endpoint: `${ORIGIN}/oauth/authorize`,
			token_endpoint: `${ORIGIN}/oauth/token`,
			registration_endpoint: `${ORIGIN}/oauth/register`,
			code_challenge_methods_supported: ["S256"],
		});
	});

	test("register, sign in, allow, exchange: the token calls the member's tools, and refreshes once", async () => {
		const { cookie } = await signInWithProvider(member);
		const { client, tokens } = await signInMcpClient(request, ORIGIN, cookie);
		expect(tokens.token_type).toBe("Bearer");
		const listed = await mcp(request, tokens.access_token, "tools/list");
		expect(listed.result?.tools as unknown[]).toHaveLength(16);
		const status = await mcp(request, tokens.access_token, "tools/call", {
			name: "get_sync_status",
			arguments: {},
		});
		expect(status.status).toBe(200);
		// The same token works on /api as that member (the tools call it in-process).
		const me = await request("/api/me", {
			headers: bearer(tokens.access_token),
		});
		expect(await me.json()).toMatchObject({ id: member.sub });

		// Refresh tokens rotate: the answer carries the next, and the spent one is refused.
		const refresh = {
			grant_type: "refresh_token",
			refresh_token: tokens.refresh_token,
			client_id: client.client_id ?? "",
		};
		const first = await tokenRequest(request, refresh);
		expect(first.status).toBe(200);
		const next = (await first.json()) as {
			access_token: string;
			refresh_token: string;
		};
		expect(next.refresh_token).not.toBe(tokens.refresh_token);
		expect((await mcp(request, next.access_token, "tools/list")).status).toBe(
			200,
		);
		const again = await tokenRequest(request, refresh);
		expect(again.status).toBe(400);
		expect(await again.json()).toMatchObject({ error: "invalid_grant" });
	});

	test("a code works once, and only with its verifier", async () => {
		const { cookie } = await signInWithProvider(member);
		const { body: client } = await register(request);
		const verifier = "v".repeat(50);
		const query = authorizeQuery(client.client_id ?? "", verifier);
		const decided = await request("/oauth/consent", {
			method: "POST",
			headers: { cookie, origin: ORIGIN, "Content-Type": "application/json" },
			body: JSON.stringify({ query: query.toString(), allow: true }),
		});
		const code =
			new URL(
				((await decided.json()) as { redirect: string }).redirect,
			).searchParams.get("code") ?? "";
		const exchange = (code_verifier: string) =>
			tokenRequest(request, {
				grant_type: "authorization_code",
				code,
				redirect_uri: REDIRECT,
				client_id: client.client_id ?? "",
				code_verifier,
			});
		// A stolen code without the verifier is useless, and spends the code.
		expect((await exchange("w".repeat(50))).status).toBe(400);
		expect((await exchange(verifier)).status).toBe(400);
	});

	// The code would go to whoever owns that address.
	test("a registered client can't send the code to an address it didn't register", async () => {
		const { body: client } = await register(request);
		const query = authorizeQuery(client.client_id ?? "", "v".repeat(50), {
			redirect_uri: "https://attacker.example/callback",
		});
		const res = await request(`/oauth/authorize?${query}`);
		expect(res.status).toBe(400);
		expect(res.headers.get("location")).toBeNull();
	});

	test("PKCE is required, and plain is refused: S256 only", async () => {
		const { body: client } = await register(request);
		for (const change of [
			{ code_challenge_method: "plain" },
			{ code_challenge_method: "" },
		]) {
			const query = authorizeQuery(
				client.client_id ?? "",
				"v".repeat(50),
				change,
			);
			if (!change.code_challenge_method) query.delete("code_challenge_method");
			const res = await request(`/oauth/authorize?${query}`);
			expect(res.status).toBe(302);
			const back = new URL(res.headers.get("location") ?? "");
			expect(back.origin + back.pathname).toBe(REDIRECT);
			expect(back.searchParams.get("error")).toBe("invalid_request");
			expect(back.searchParams.has("code")).toBe(false);
		}
	});

	test("a token for another resource isn't issued here", async () => {
		const { body: client } = await register(request);
		const query = authorizeQuery(client.client_id ?? "", "v".repeat(50), {
			resource: "https://music.test",
		});
		const back = new URL(
			(await request(`/oauth/authorize?${query}`)).headers.get("location") ??
				"",
		);
		expect(back.searchParams.get("error")).toBe("invalid_target");
	});

	test("registration refuses redirect URIs a browser would run, or plain http off this machine", async () => {
		for (const uri of [
			"javascript:alert(1)",
			"http://evil.example/cb",
			"https://ok.example/cb#frag",
		]) {
			const { status, body } = await register(request, {
				redirect_uris: [uri],
			});
			expect(status).toBe(400);
			expect(body.error).toBe("invalid_redirect_uri");
		}
	});

	// Consent rides on the session cookie: another site's form must not be
	// able to allow a client in the member's name.
	test("consent from another origin is refused", async () => {
		const { cookie } = await signInWithProvider(member);
		const { body: client } = await register(request);
		const res = await request("/oauth/consent", {
			method: "POST",
			headers: {
				cookie,
				origin: "https://evil.example",
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				query: authorizeQuery(
					client.client_id ?? "",
					"v".repeat(50),
				).toString(),
				allow: true,
			}),
		});
		expect(res.status).toBe(403);
	});

	test("a confidential client needs its secret at the token endpoint", async () => {
		const { body: client } = await register(request, {
			token_endpoint_auth_method: "client_secret_post",
		});
		expect(client.client_secret).toBeTruthy();
		const res = await tokenRequest(request, {
			grant_type: "refresh_token",
			refresh_token: "x",
			client_id: client.client_id ?? "",
		});
		expect(res.status).toBe(401);
		expect(await res.json()).toMatchObject({ error: "invalid_client" });
	});
});

// The docs' API reference is the committed openapi.json: Mintlify publishes it
// as is, so a route, parameter or guard changed without `bun run openapi`
// would leave the reference describing an API that isn't there.
describe("API reference", () => {
	test("the committed OpenAPI document is the routes' own", async () => {
		const { openApiDocument } = await import("../src/openapi.ts");
		const committed = await Bun.file(
			join(import.meta.dir, "../../../sites/docs/api-reference/openapi.json"),
		).json();
		expect(JSON.parse(JSON.stringify(await openApiDocument()))).toEqual(
			committed,
		);
	});
});

describe("the exercise overview and list", () => {
	const stranger = {
		sub: "member3",
		email: "stranger@example.com",
		name: "Stranger",
	};
	// Other tests give member1 activities of their own; this block counts
	// on knowing every one of the runner's.
	const runner = {
		sub: "member4",
		email: "runner@example.com",
		name: "Runner",
	};
	const as = async (user: typeof stranger) =>
		bearer(await idpToken(user, ORIGIN));
	const DAY = 86_400_000;
	const mcp = async (
		name: string,
		args: Record<string, unknown> = {},
		user: { sub: string; email: string; name: string } = runner,
	) => {
		const res = await request("/mcp", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json, text/event-stream",
				...bearer(await idpToken(user, ORIGIN)),
			},
			body: JSON.stringify({
				jsonrpc: "2.0",
				id: 1,
				method: "tools/call",
				params: { name, arguments: args },
			}),
		});
		const raw = await res.text();
		const data = raw.startsWith("{")
			? raw
			: (raw.match(/^data: (.*)$/m)?.[1] ?? "null");
		const { result } = JSON.parse(data) as {
			result: { structuredContent: { activities: object[] } };
		};
		return result.structuredContent;
	};

	beforeAll(async () => {
		const { db } = await import("../src/db/index.ts");
		const schema = await import("../src/db/schema.ts");
		const { hashApiKey } = await import("../src/lib/api-key.ts");
		await db.insert(schema.users).values(
			[stranger, runner].map((u) => ({
				id: u.sub,
				name: u.name,
				email: u.email,
				password: "",
				apiKeyHash: hashApiKey(`tillia_sk_${u.sub}`),
			})),
		);
		const run = (
			userId: string,
			n: number,
			daysAgo: number,
			typeKey = "running",
		) => ({
			garminActivityId: `${userId}-${n}`,
			typeKey,
			startTimeLocal: new Date(Date.now() - daysAgo * DAY),
			startTimeGmt: new Date(Date.now() - daysAgo * DAY),
			distanceM: 10_000,
			durationS: 3600,
			userId,
			integrationId: "none",
		});
		const [opened] = await db
			.insert(schema.activities)
			.values([
				// This week's window (7d is today and the six days before)...
				run(runner.sub, 1, 0),
				run(runner.sub, 2, 3),
				// ...and the week before it, which is what "up" compares with.
				run(runner.sub, 3, 10),
				// A ride the same week: counts for cycling, not for running.
				run(runner.sub, 4, 2, "road_biking"),
				// Someone else's, inside the window: must count for nobody else.
				run(stranger.sub, 1, 1),
				// Outside the week, so the stranger's totals stay one session.
				run(stranger.sub, 2, 20, "strength_training"),
			])
			.returning();
		if (!opened) throw new Error("no activity");
		// Opened once, so its details (and route) are cached.
		await db.insert(schema.activityDetails).values({
			activityId: opened.id,
			version: 2,
			route: Array.from({ length: 500 }, (_, i) => ({
				lat: 51 + i / 1000,
				lon: 0,
				alt: null,
			})),
		});
	});

	const summary = async (user: typeof stranger, query = "range=7d") => {
		const res = await request(`/api/activities/summary?${query}`, {
			headers: await as(user),
		});
		expect(res.status).toBe(200);
		return (await res.json()) as {
			current: { sessions: number; minutes: number; km: number };
			previous: { sessions: number };
			buckets: {
				minutes: number;
				bySport: Record<string, { minutes: number } | undefined>;
			}[];
			sports: string[];
		};
	};

	test("totals the period and the one before it, for the caller only", async () => {
		const mine = await summary(runner, "range=7d&kinds=running");
		// The stranger's run on the same days isn't in here, nor the ride.
		expect(mine.current).toMatchObject({ sessions: 2, minutes: 120, km: 20 });
		expect(mine.previous.sessions).toBe(1);
		// Every day of the week is a bucket, run or not, and the time lands
		// in them: a bar per day lines up with the axis.
		expect(mine.buckets).toHaveLength(7);
		expect(mine.buckets.reduce((s, b) => s + b.minutes, 0)).toBe(120);

		expect((await summary(stranger)).current.sessions).toBe(1);
	});

	test("the page's sport filter narrows the totals, and lists only sports done", async () => {
		// No filter: every sport, the ride included.
		expect((await summary(runner)).current.sessions).toBe(3);
		expect(
			(await summary(runner, "range=7d&kinds=cycling")).current.sessions,
		).toBe(1);
		// Someone who never swam or lifted isn't offered those to filter by.
		expect((await summary(runner)).sports.sort()).toEqual([
			"cycling",
			"running",
		]);
	});

	test("each bar splits by sport, so the chart can stack them in their colours", async () => {
		const { buckets } = await summary(runner);
		// The parts add up to the bar: a stacked bar is never taller or
		// shorter than its total.
		for (const b of buckets) {
			const parts = Object.values(b.bySport).reduce(
				(s, p) => s + (p?.minutes ?? 0),
				0,
			);
			expect(parts).toBe(b.minutes);
		}
		const sum = (kind: string) =>
			buckets.reduce((s, b) => s + (b.bySport[kind]?.minutes ?? 0), 0);
		// Two runs and one ride this week; last week's run stays out.
		expect(sum("running")).toBe(120);
		expect(sum("cycling")).toBe(60);
	});

	test("refuses a period it doesn't know rather than guessing one", async () => {
		const res = await request("/api/activities/summary?range=2w", {
			headers: await as(runner),
		});
		expect(res.status).toBe(400);
	});

	test("the list carries a thinned route outline for opened activities", async () => {
		const res = await request("/api/activities", {
			headers: await as(runner),
		});
		const { activities } = (await res.json()) as {
			activities: { routePreview: [number, number][] | null }[];
		};
		const outlines = activities.map((a) => a.routePreview);
		// Only the opened one has details to draw from.
		expect(outlines.filter(Boolean)).toHaveLength(1);
		// A thumbnail needs a few dozen points, not the watch's thousands.
		expect(outlines.find(Boolean)?.length).toBeLessThanOrEqual(41);
	});

	test("MCP's sport filters reach the API's sports", async () => {
		// "strength" used to pass through as-is and match nothing.
		const lifts = await mcp("list_activities", { kind: "strength" }, stranger);
		expect(lifts.activities).toHaveLength(1);
		const rides = await mcp("list_activities", { kind: "cycling" });
		expect(rides.activities).toHaveLength(1);
	});

	test("MCP listings leave the route outline (GPS) out", async () => {
		const { activities } = await mcp("list_activities");
		expect(activities.length).toBeGreaterThan(0);
		for (const a of activities) expect(a).not.toHaveProperty("routePreview");
	});
});
