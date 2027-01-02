/**
 * Local mode, as a real server (its own process: the mode is read once, at
 * start) over plain http, the way a LAN install without TLS runs it: the
 * owner from the environment, invite links, removing a member, the sign-in
 * rate limit, and MCP clients signing in with a tillia password.
 */
import { Database } from "bun:sqlite";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SignJWT } from "jose";
import { mcp, signInMcpClient } from "./oauth-flow.ts";

const OWNER = { email: "owner@example.com", password: "correct horse battery" };

let dir: string;
let origin: string;
let server: Bun.Subprocess | undefined;

async function freePort() {
	const probe = Bun.serve({ port: 0, fetch: () => new Response() });
	const { port } = probe;
	probe.stop(true);
	return port;
}

/** Starts tillia in local mode on `origin`, with `password` as the owner's. */
async function boot(password = OWNER.password) {
	server?.kill();
	await server?.exited;
	server = Bun.spawn(
		[process.execPath, join(import.meta.dir, "../src/index.ts")],
		{
			cwd: dir,
			env: {
				PATH: Bun.env.PATH ?? "",
				PORT: new URL(origin).port,
				ORIGIN: origin,
				DB_FILE_NAME: join(dir, "sqlite.db"),
				ENCRYPTION_KEY:
					"3f9a1c0e7b2d4f6a8c1e3b5d7f9a2c4e6b8d0f1a3c5e7b9d2f4a6c8e0b1d3f5a",
				TILLIA_ADMIN_EMAIL: OWNER.email,
				TILLIA_ADMIN_PASSWORD: password,
				AI_BASE_URL: "",
			},
			stdout: "ignore",
			stderr: "pipe",
		},
	);
	for (let i = 0; i < 100; i++) {
		const up = await fetch(`${origin}/health`).catch(() => undefined);
		if (up?.ok) return;
		await Bun.sleep(50);
	}
	throw new Error(
		`tillia didn't start: ${await new Response(server.stderr as ReadableStream).text()}`,
	);
}

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "tillia-local-test-"));
	origin = `http://127.0.0.1:${await freePort()}`;
	await boot();
});

afterAll(async () => {
	server?.kill();
	await server?.exited;
	await rm(dir, { recursive: true, force: true });
});

const send = (path: string, init?: RequestInit) =>
	fetch(new URL(path, origin), { redirect: "manual", ...init });

const json = (body: unknown, cookie?: string): RequestInit => ({
	method: "POST",
	headers: {
		"Content-Type": "application/json",
		origin,
		...(cookie && { cookie }),
	},
	body: JSON.stringify(body),
});

const sessionOf = (res: Response) =>
	res.headers
		.getSetCookie()
		.find((c) => c.startsWith("tillia_session="))
		?.split(";")[0] ?? "";

async function signIn(email: string, password: string, ip = "198.51.100.1") {
	const res = await send("/auth/login", {
		...json({ email, password }),
		headers: { ...json({}).headers, "x-forwarded-for": ip },
	});
	return { res, cookie: sessionOf(res) };
}

describe("local mode", () => {
	test("offers the password form", async () => {
		expect(await (await send("/auth/config")).json()).toEqual({
			mode: "local",
		});
	});

	// Over http the cookie can't be __Host- or Secure (the browser would drop
	// it), so it's plain tillia_session, still HttpOnly and SameSite=Lax.
	test("the owner signs in with the environment's password; the cookie works over http", async () => {
		const { res, cookie } = await signIn(
			OWNER.email.toUpperCase(),
			OWNER.password,
		);
		expect(res.status).toBe(204);
		const set =
			res.headers.getSetCookie().find((c) => c.startsWith("tillia_session=")) ??
			"";
		expect(set).toContain("HttpOnly");
		expect(set).toContain("SameSite=Lax");
		expect(set).not.toContain("Secure");
		// TILLIA_SESSION_TTL unset: a session left alone ends after 30 minutes.
		expect(set).toContain("Max-Age=1800");
		const me = await (await send("/auth/me", { headers: { cookie } })).json();
		expect(me).toMatchObject({ email: OWNER.email, owner: true });
	});

	test("a wrong password, or someone unknown, is the same refusal", async () => {
		for (const email of [OWNER.email, "nobody@example.com"]) {
			const { res } = await signIn(email, "not the password", "198.51.100.2");
			expect(res.status).toBe(401);
			expect(await res.json()).toMatchObject({ error: "invalid_credentials" });
		}
	});

	// Guessing must be hopeless: after a few failures even the right
	// password waits, from any address, and the answer says how long.
	test("five failures for one email: 429 with Retry-After, even with the right password", async () => {
		const target = "ratelimited@example.com";
		for (let i = 0; i < 5; i++)
			expect(
				(await signIn(target, `guess ${i}`, `203.0.113.${i}`)).res.status,
			).toBe(401);
		const blocked = await signIn(target, "guess 6", "203.0.113.99");
		expect(blocked.res.status).toBe(429);
		expect(Number(blocked.res.headers.get("retry-after"))).toBeGreaterThan(0);
	});

	test("twenty failures from one address: that address waits, for any email", async () => {
		for (let i = 0; i < 20; i++)
			await signIn(`spray${i}@example.com`, "x", "192.0.2.50");
		const { res } = await signIn(OWNER.email, OWNER.password, "192.0.2.50");
		expect(res.status).toBe(429);
	});

	test("a sign-in posted from another site is refused", async () => {
		const res = await send("/auth/login", {
			...json({ email: OWNER.email, password: OWNER.password }),
			headers: {
				"Content-Type": "application/json",
				origin: "https://evil.example",
			},
		});
		expect(res.status).toBe(403);
	});

	// There is no provider in local mode: a JWT, however well-formed, is
	// no way in.
	test("an IdP-style JWT bearer is refused", async () => {
		const jwt = await new SignJWT({ email: OWNER.email })
			.setProtectedHeader({ alg: "HS256" })
			.setSubject("anyone")
			.setAudience(origin)
			.setExpirationTime("1h")
			.sign(new TextEncoder().encode("k".repeat(32)));
		const res = await send("/api/me", {
			headers: { Authorization: `Bearer ${jwt}` },
		});
		expect(res.status).toBe(401);
		expect(
			(
				await send("/mcp", {
					method: "POST",
					headers: { Authorization: `Bearer ${jwt}` },
				})
			).status,
		).toBe(401);
	});
});

describe("invites and members", () => {
	let owner: string;
	beforeAll(async () => {
		owner = (await signIn(OWNER.email, OWNER.password, "198.51.100.10")).cookie;
	});

	const invite = async (email: string) => {
		const res = await send("/api/members/invites", json({ email }, owner));
		expect(res.status).toBe(201);
		return (await res.json()) as { id: string; url: string };
	};

	test("an invite link works once: the invitee sets a password and is in; the link is then spent", async () => {
		const { url } = await invite("Bea@Example.com");
		const token = new URL(url).pathname.split("/").pop() ?? "";
		expect(url.startsWith(`${origin}/invite/`)).toBe(true);
		expect(await (await send(`/auth/invites/${token}`)).json()).toMatchObject({
			email: "bea@example.com",
		});

		const accept = await send(
			`/auth/invites/${token}`,
			json({ name: "Bea", password: "bea's own password" }),
		);
		expect(accept.status).toBe(204);
		const me = await (
			await send("/auth/me", { headers: { cookie: sessionOf(accept) } })
		).json();
		expect(me).toMatchObject({
			email: "bea@example.com",
			name: "Bea",
			owner: false,
		});

		// Spent: nobody else can use the same link to make an account.
		const reuse = await send(
			`/auth/invites/${token}`,
			json({ name: "Mallory", password: "mallory password" }),
		);
		expect(reuse.status).toBe(404);
		expect((await send(`/auth/invites/${token}`)).status).toBe(404);
		expect(
			(await signIn("bea@example.com", "bea's own password", "198.51.100.11"))
				.res.status,
		).toBe(204);
	});

	test("an invite's password must be long enough, and doesn't spend the link", async () => {
		const { url } = await invite("cy@example.com");
		const token = new URL(url).pathname.split("/").pop() ?? "";
		expect(
			(
				await send(
					`/auth/invites/${token}`,
					json({ name: "Cy", password: "short" }),
				)
			).status,
		).toBe(400);
		expect((await send(`/auth/invites/${token}`)).status).toBe(200);
	});

	test("a withdrawn invite can't be used", async () => {
		const { id, url } = await invite("dee@example.com");
		expect(
			(
				await send(`/api/members/invites/${id}`, {
					method: "DELETE",
					headers: { cookie: owner, origin },
				})
			).status,
		).toBe(204);
		const token = new URL(url).pathname.split("/").pop() ?? "";
		expect(
			(
				await send(
					`/auth/invites/${token}`,
					json({ name: "Dee", password: "dee's password!" }),
				)
			).status,
		).toBe(404);
	});

	test("an email that already has an account can't be invited", async () => {
		expect(
			(await send("/api/members/invites", json({ email: OWNER.email }, owner)))
				.status,
		).toBe(409);
	});

	// Owner = the TILLIA_ADMIN_EMAIL account; there is no role to grant.
	test("only the owner sees members and makes invites", async () => {
		const { url } = await invite("eli@example.com");
		const token = new URL(url).pathname.split("/").pop() ?? "";
		const eli = sessionOf(
			await send(
				`/auth/invites/${token}`,
				json({ name: "Eli", password: "eli's password!" }),
			),
		);
		expect(
			(await send("/api/members", { headers: { cookie: eli } })).status,
		).toBe(403);
		expect(
			(
				await send(
					"/api/members/invites",
					json({ email: "x@example.com" }, eli),
				)
			).status,
		).toBe(403);
	});

	test("a removed member is signed out, can't sign in, and leaves nothing behind", async () => {
		const { url } = await invite("fay@example.com");
		const token = new URL(url).pathname.split("/").pop() ?? "";
		const fay = sessionOf(
			await send(
				`/auth/invites/${token}`,
				json({ name: "Fay", password: "fay's password!" }),
			),
		);
		const logged = await send("/api/cycle/2026-12-01", {
			method: "PUT",
			headers: { cookie: fay, origin, "Content-Type": "application/json" },
			body: JSON.stringify({ flow: "light" }),
		});
		expect(logged.status).toBe(200);
		const { members } = (await (
			await send("/api/members", { headers: { cookie: owner } })
		).json()) as {
			members: { id: string; email: string; owner: boolean }[];
		};
		const fayId = members.find((m) => m.email === "fay@example.com")?.id ?? "";
		expect(members.find((m) => m.email === OWNER.email)?.owner).toBe(true);

		const removed = await send(`/api/members/${fayId}`, {
			method: "DELETE",
			headers: { cookie: owner, origin },
		});
		expect(removed.status).toBe(204);
		expect((await send("/auth/me", { headers: { cookie: fay } })).status).toBe(
			401,
		);
		expect(
			(await signIn("fay@example.com", "fay's password!", "198.51.100.12")).res
				.status,
		).toBe(401);
		const after = (await (
			await send("/api/members", { headers: { cookie: owner } })
		).json()) as {
			members: { email: string }[];
		};
		expect(after.members.map((m) => m.email)).not.toContain("fay@example.com");
		const db = new Database(join(dir, "sqlite.db"), { readonly: true });
		expect(
			db
				.query("select count(*) n from cycle_days where user_id = ?")
				.get(fayId),
		).toEqual({ n: 0 });
		expect(
			db.query("select count(*) n from sessions where user_id = ?").get(fayId),
		).toEqual({ n: 0 });
		db.close();
	});

	// It's about the whole server, and a yes sends it off: nobody else's call.
	test("only the owner sees and allows the usage report", async () => {
		const path = "/api/instance/usage-report";
		const allow = (on: boolean, cookie?: string) =>
			send(path, { ...json({ on }, cookie), method: "PUT" });
		const { cookie: member } = await signIn(
			"bea@example.com",
			"bea's own password",
			"198.51.100.40",
		);
		expect((await send(path)).status).toBe(401);
		expect((await send(path, { headers: { cookie: member } })).status).toBe(
			403,
		);
		expect((await allow(true, member)).status).toBe(403);

		const choice = async () => {
			const res = await send(path, { headers: { cookie: owner } });
			return ((await res.json()) as { on: boolean | null }).on;
		};
		expect(await choice()).toBeNull();
		// An app the owner connected is the owner elsewhere, but not for a yes.
		const { tokens } = await signInMcpClient(send, origin, owner);
		const authorization = `Bearer ${tokens.access_token}`;
		expect(
			(await send("/api/members", { headers: { authorization } })).status,
		).toBe(200);
		const asApp = await send(path, {
			method: "PUT",
			headers: {
				authorization,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({ on: true }),
		});
		expect(asApp.status).toBe(401);
		expect(await choice()).toBeNull();
		expect((await allow(true, owner)).status).toBe(200);
		expect(await choice()).toBe(true);
		expect((await allow(false, owner)).status).toBe(200);
		expect(await choice()).toBe(false);
	});

	test("the owner can't remove their own account", async () => {
		const me = (await (
			await send("/auth/me", { headers: { cookie: owner } })
		).json()) as { id: string };
		expect(
			(
				await send(`/api/members/${me.id}`, {
					method: "DELETE",
					headers: { cookie: owner, origin },
				})
			).status,
		).toBe(400);
	});
});

describe("MCP clients, signed in with a tillia password", () => {
	test("DCR, PKCE and consent give a token that calls a tool; signed out, /mcp names the metadata", async () => {
		const unauthenticated = await send("/mcp", { method: "POST" });
		expect(unauthenticated.status).toBe(401);
		expect(unauthenticated.headers.get("www-authenticate")).toBe(
			`Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource"`,
		);
		const { cookie } = await signIn(
			OWNER.email,
			OWNER.password,
			"198.51.100.20",
		);
		const { tokens } = await signInMcpClient(send, origin, cookie);
		const called = await mcp(send, tokens.access_token, "tools/call", {
			name: "sync_status",
			arguments: {},
		});
		expect(called.status).toBe(200);
		expect(called.result?.isError).toBeFalsy();
	});
});

// The variable is the owner's password: a forgotten one is reset by
// changing it and restarting, which also ends the owner's sessions.
describe("the owner's password follows TILLIA_ADMIN_PASSWORD", () => {
	test("changed and restarted: the old password and old sessions stop working", async () => {
		const { cookie } = await signIn(
			OWNER.email,
			OWNER.password,
			"198.51.100.30",
		);
		await boot("a brand new owner password");
		expect((await send("/auth/me", { headers: { cookie } })).status).toBe(401);
		expect(
			(await signIn(OWNER.email, OWNER.password, "198.51.100.31")).res.status,
		).toBe(401);
		expect(
			(await signIn(OWNER.email, "a brand new owner password", "198.51.100.32"))
				.res.status,
		).toBe(204);
	});
});
