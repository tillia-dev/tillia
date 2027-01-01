/**
 * Tillia as the OAuth authorization server for its MCP clients (the MCP
 * authorization spec): protected-resource metadata (RFC 9728), server
 * metadata (RFC 8414), dynamic client registration (RFC 7591), the
 * authorization code grant with PKCE, S256 only (RFC 7636), and rotating
 * refresh tokens. The person signs in with whichever mode is active, then
 * allows the client on the web app's consent page (/consent).
 *
 * Tokens are opaque (`tillia_at_…`, `tillia_rt_…`) and stored as their
 * SHA-256, each bound to a client, a member and the resource: tillia's
 * origin, the audience every access token is for.
 */
import { timingSafeEqual } from "node:crypto";
import { OAuthClientMetadataSchema } from "@modelcontextprotocol/core";
import { and, eq, gt, lte } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { origin } from "../config";
import { db } from "../db";
import * as schema from "../db/schema";
import { localeOf, translatorOf } from "../i18n";
import { page, randomToken, sha256 } from "./page";
import { clientIp, rateLimit } from "./rate-limit";
import type { User } from "./session";

export const SCOPE = "mcp";
const CODE_TTL = 5 * 60 * 1000;
const ACCESS_TTL = 60 * 60 * 1000;
const REFRESH_TTL = 30 * 24 * 60 * 60 * 1000;
export const ACCESS_PREFIX = "tillia_at_";
const REFRESH_PREFIX = "tillia_rt_";
export const resourceMetadataUrl = `${origin}/.well-known/oauth-protected-resource`;
/** Registrations per address per hour: registering is open to anyone. */
const registrations = rateLimit(30, 60 * 60 * 1000);

/**
 * The resource a request names, as tillia's audience: the origin itself or
 * its /mcp, the MCP server's URL (RFC 8707). Absent means this server too.
 * Undefined for anything else: a token for another server isn't issued here.
 */
function resourceOf(value: string | undefined) {
	if (!value) return origin;
	const trimmed = value.replace(/\/$/, "");
	return trimmed === origin || trimmed === `${origin}/mcp` ? origin : undefined;
}

const serverMetadata = {
	issuer: origin,
	authorization_endpoint: `${origin}/oauth/authorize`,
	token_endpoint: `${origin}/oauth/token`,
	registration_endpoint: `${origin}/oauth/register`,
	scopes_supported: [SCOPE],
	response_types_supported: ["code"],
	response_modes_supported: ["query"],
	grant_types_supported: ["authorization_code", "refresh_token"],
	token_endpoint_auth_methods_supported: [
		"none",
		"client_secret_basic",
		"client_secret_post",
	],
	code_challenge_methods_supported: ["S256"],
	authorization_response_iss_parameter_supported: true,
};

const resourceMetadata = {
	resource: origin,
	resource_name: "Tillia",
	authorization_servers: [origin],
	bearer_methods_supported: ["header"],
	scopes_supported: [SCOPE],
};

/**
 * A redirect URI a client may register: https, http on the loopback
 * interface (native apps, RFC 8252 §7.3), or an app's own scheme; never
 * a scheme a browser would run, and no fragment.
 */
function allowedRedirect(uri: string) {
	let url: URL;
	try {
		url = new URL(uri);
	} catch {
		return false;
	}
	if (url.hash) return false;
	if (url.protocol === "https:") return true;
	if (url.protocol === "http:")
		return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
	return !["javascript:", "data:", "file:", "blob:", "vbscript:"].includes(
		url.protocol,
	);
}

const oauthError = (
	c: Context,
	error: string,
	description: string,
	status: 400 | 401 = 400,
) => {
	c.header("Cache-Control", "no-store");
	return c.json({ error, error_description: description }, status);
};

/** An authorization request (query of /oauth/authorize, as /consent passes it on). */
export type AuthorizationRequest = {
	clientId: string;
	clientName: string;
	redirectUri: string;
	state: string | undefined;
	codeChallenge: string;
	resource: string;
};

type Checked =
	| { ok: true; request: AuthorizationRequest }
	/** Can't go back to the client: the redirect URI isn't one it registered. */
	| { ok: false; fatal: "auth.unknownApp" | "auth.unknownAddress" }
	| { ok: false; redirect: string };

function backTo(
	redirectUri: string,
	params: Record<string, string | undefined>,
) {
	const url = new URL(redirectUri);
	for (const [k, v] of Object.entries(params))
		if (v !== undefined) url.searchParams.set(k, v);
	// RFC 9207: the answer names who sent it.
	url.searchParams.set("iss", origin);
	return url.href;
}

/** Everything an authorization request must be before a person is asked. */
export async function checkAuthorization(q: URLSearchParams): Promise<Checked> {
	const clientId = q.get("client_id") ?? "";
	const [client] = clientId
		? await db
				.select()
				.from(schema.oauthClients)
				.where(eq(schema.oauthClients.id, clientId))
				.limit(1)
		: [];
	if (!client) return { ok: false, fatal: "auth.unknownApp" };
	const asked = q.get("redirect_uri");
	const redirectUri =
		asked ??
		(client.redirectUris.length === 1 ? client.redirectUris[0] : undefined);
	// Exactly as registered: a code must never be sent anywhere else.
	if (!redirectUri || !client.redirectUris.includes(redirectUri))
		return {
			ok: false,
			fatal: "auth.unknownAddress",
		};
	const state = q.get("state") ?? undefined;
	const refuse = (error: string, description: string) => ({
		ok: false as const,
		redirect: backTo(redirectUri, {
			error,
			error_description: description,
			state,
		}),
	});
	if (q.get("response_type") !== "code")
		return refuse("unsupported_response_type", "Only response_type=code");
	const codeChallenge = q.get("code_challenge");
	if (!codeChallenge)
		return refuse("invalid_request", "PKCE is required (code_challenge)");
	// No method means plain (RFC 7636 §4.3), which isn't taken either.
	if (q.get("code_challenge_method") !== "S256")
		return refuse("invalid_request", "Only code_challenge_method=S256");
	if (!/^[A-Za-z0-9_-]{43}$/.test(codeChallenge))
		return refuse(
			"invalid_request",
			"code_challenge isn't a base64url SHA-256",
		);
	const resource = resourceOf(q.get("resource") ?? undefined);
	if (!resource) return refuse("invalid_target", `The resource is ${origin}`);
	const name = client.metadata.client_name;
	return {
		ok: true,
		request: {
			clientId,
			clientName: typeof name === "string" && name ? name : "An MCP client",
			redirectUri,
			state,
			codeChallenge,
			resource,
		},
	};
}

/** The person's answer on /consent: a code for the client, or its refusal. */
export async function decide(
	request: AuthorizationRequest,
	user: User,
	allow: boolean,
) {
	if (!allow)
		return backTo(request.redirectUri, {
			error: "access_denied",
			state: request.state,
		});
	const code = randomToken();
	const now = new Date();
	await db
		.delete(schema.oauthCodes)
		.where(lte(schema.oauthCodes.expiresAt, now));
	await db.insert(schema.oauthCodes).values({
		id: sha256(code),
		clientId: request.clientId,
		userId: user.id,
		redirectUri: request.redirectUri,
		codeChallenge: request.codeChallenge,
		scope: SCOPE,
		resource: request.resource,
		expiresAt: new Date(now.getTime() + CODE_TTL),
	});
	return backTo(request.redirectUri, { code, state: request.state });
}

/** The member an access token tillia issued belongs to, while it's valid. */
export async function accessTokenUserId(token: string) {
	const [row] = await db
		.select({ userId: schema.oauthTokens.userId })
		.from(schema.oauthTokens)
		.where(
			and(
				eq(schema.oauthTokens.id, sha256(token)),
				eq(schema.oauthTokens.kind, "access"),
				eq(schema.oauthTokens.resource, origin),
				gt(schema.oauthTokens.expiresAt, new Date()),
			),
		)
		.limit(1);
	return row?.userId;
}

async function issueTokens(grant: {
	clientId: string;
	userId: string;
	scope: string;
	resource: string;
}) {
	const access = ACCESS_PREFIX + randomToken();
	const refresh = REFRESH_PREFIX + randomToken();
	const now = Date.now();
	await db
		.delete(schema.oauthTokens)
		.where(lte(schema.oauthTokens.expiresAt, new Date(now)));
	await db.insert(schema.oauthTokens).values([
		{
			id: sha256(access),
			kind: "access",
			...grant,
			expiresAt: new Date(now + ACCESS_TTL),
		},
		{
			id: sha256(refresh),
			kind: "refresh",
			...grant,
			expiresAt: new Date(now + REFRESH_TTL),
		},
	]);
	return {
		access_token: access,
		token_type: "Bearer",
		expires_in: ACCESS_TTL / 1000,
		refresh_token: refresh,
		scope: grant.scope,
	};
}

const sameSecret = (secret: string, hash: string) =>
	timingSafeEqual(Buffer.from(sha256(secret)), Buffer.from(hash));

/** The client a token request authenticates as (RFC 6749 §2.3), or undefined. */
async function authenticateClient(c: Context, form: Record<string, string>) {
	let id = form.client_id;
	let secret = form.client_secret;
	const basic = c.req.header("authorization")?.match(/^Basic\s+(.+)$/i)?.[1];
	if (basic) {
		const [user, pass] = Buffer.from(basic, "base64").toString().split(":");
		id = decodeURIComponent(user ?? "");
		secret = decodeURIComponent(pass ?? "");
	}
	if (!id) return undefined;
	const [client] = await db
		.select()
		.from(schema.oauthClients)
		.where(eq(schema.oauthClients.id, id))
		.limit(1);
	if (!client) return undefined;
	if (client.secretHash) {
		if (!secret || !sameSecret(secret, client.secretHash)) return undefined;
	}
	return client;
}

const s256 = (verifier: string) =>
	new Bun.CryptoHasher("sha256").update(verifier).digest("base64url");

export const oauthRoutes = new Hono();

for (const path of [
	"/.well-known/oauth-protected-resource",
	"/.well-known/oauth-protected-resource/*",
])
	oauthRoutes.get(path, (c) => c.json(resourceMetadata));
for (const path of [
	"/.well-known/oauth-authorization-server",
	"/.well-known/oauth-authorization-server/*",
])
	oauthRoutes.get(path, (c) => c.json(serverMetadata));

oauthRoutes.post("/oauth/register", async (c) => {
	const ip = clientIp(c);
	const wait = registrations.retryAfter(ip);
	if (wait > 0) {
		c.header("Retry-After", String(wait));
		return oauthError(
			c,
			"rate_limited",
			"Too many registrations; try again later",
			400,
		);
	}
	registrations.hit(ip);
	const body = (await c.req.json().catch(() => null)) as {
		redirect_uris?: unknown;
	} | null;
	const uris = Array.isArray(body?.redirect_uris) ? body.redirect_uris : [];
	const bad = uris.find((u) => typeof u !== "string" || !allowedRedirect(u));
	if (uris.length === 0 || bad !== undefined)
		return oauthError(
			c,
			"invalid_redirect_uri",
			`Not an acceptable redirect URI: ${bad ?? "none given"}`,
		);
	const parsed = OAuthClientMetadataSchema.safeParse(body);
	if (!parsed.success)
		return oauthError(
			c,
			"invalid_client_metadata",
			parsed.error.issues[0]?.message ?? "Invalid metadata",
		);
	const meta = parsed.data;
	const grantTypes = meta.grant_types ?? [
		"authorization_code",
		"refresh_token",
	];
	if (grantTypes.some((g) => !serverMetadata.grant_types_supported.includes(g)))
		return oauthError(
			c,
			"invalid_client_metadata",
			"grant_types: authorization_code and refresh_token only",
		);
	const responseTypes = meta.response_types ?? ["code"];
	if (responseTypes.some((r) => r !== "code"))
		return oauthError(
			c,
			"invalid_client_metadata",
			"response_types: code only",
		);
	// RFC 7591's default is client_secret_basic.
	const method = meta.token_endpoint_auth_method ?? "client_secret_basic";
	if (!serverMetadata.token_endpoint_auth_methods_supported.includes(method))
		return oauthError(
			c,
			"invalid_client_metadata",
			`token_endpoint_auth_method ${method} isn't supported`,
		);

	const clientId = randomToken();
	const secret = method === "none" ? undefined : randomToken();
	const now = new Date();
	const registered = {
		...meta,
		grant_types: grantTypes,
		response_types: responseTypes,
		token_endpoint_auth_method: method,
		scope: SCOPE,
	};
	await db.insert(schema.oauthClients).values({
		id: clientId,
		secretHash: secret ? sha256(secret) : null,
		redirectUris: meta.redirect_uris,
		metadata: registered,
		createdAt: now,
	});
	c.header("Cache-Control", "no-store");
	return c.json(
		{
			...registered,
			client_id: clientId,
			client_id_issued_at: Math.floor(now.getTime() / 1000),
			...(secret && { client_secret: secret, client_secret_expires_at: 0 }),
		},
		201,
	);
});

// Checked here so a bad request never reaches the consent page; a good one
// goes on to it with the same query, where the person signs in and decides.
oauthRoutes.get("/oauth/authorize", async (c) => {
	const query = new URL(c.req.url).searchParams;
	const checked = await checkAuthorization(query);
	if (checked.ok) return c.redirect(`/consent?${query}`, 302);
	if ("redirect" in checked) return c.redirect(checked.redirect, 302);
	return c.html(
		page(localeOf(c), "Tillia", translatorOf(c)(checked.fatal)),
		400,
	);
});

oauthRoutes.post("/oauth/token", async (c) => {
	const form: Record<string, string> = {};
	for (const [k, v] of Object.entries(
		await c.req.parseBody().catch(() => ({})),
	))
		if (typeof v === "string") form[k] = v;
	const client = await authenticateClient(c, form);
	if (!client)
		return oauthError(
			c,
			"invalid_client",
			"Unknown client or wrong secret",
			401,
		);
	if (form.resource !== undefined && !resourceOf(form.resource))
		return oauthError(c, "invalid_target", `The resource is ${origin}`);

	if (form.grant_type === "authorization_code") {
		// Spent by this request, whatever comes next: a code works once.
		const [code] = await db
			.delete(schema.oauthCodes)
			.where(eq(schema.oauthCodes.id, sha256(form.code ?? "")))
			.returning();
		const verifier = form.code_verifier ?? "";
		if (
			!code ||
			code.expiresAt.getTime() <= Date.now() ||
			code.clientId !== client.id ||
			code.redirectUri !== form.redirect_uri ||
			!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) ||
			s256(verifier) !== code.codeChallenge
		)
			return oauthError(
				c,
				"invalid_grant",
				"The code is invalid, spent, expired or not this client's",
			);
		c.header("Cache-Control", "no-store");
		return c.json(
			await issueTokens({
				clientId: client.id,
				userId: code.userId,
				scope: code.scope,
				resource: code.resource,
			}),
		);
	}
	if (form.grant_type === "refresh_token") {
		// Rotation: a refresh token works once; its answer carries the next.
		const [grant] = await db
			.delete(schema.oauthTokens)
			.where(
				and(
					eq(schema.oauthTokens.id, sha256(form.refresh_token ?? "")),
					eq(schema.oauthTokens.kind, "refresh"),
				),
			)
			.returning();
		if (
			!grant ||
			grant.expiresAt.getTime() <= Date.now() ||
			grant.clientId !== client.id
		)
			return oauthError(
				c,
				"invalid_grant",
				"The refresh token is invalid, spent or expired",
			);
		const [member] = await db
			.select({ id: schema.users.id })
			.from(schema.users)
			.where(eq(schema.users.id, grant.userId))
			.limit(1);
		if (!member) return oauthError(c, "invalid_grant", "The account is gone");
		c.header("Cache-Control", "no-store");
		return c.json(
			await issueTokens({
				clientId: client.id,
				userId: grant.userId,
				scope: grant.scope,
				resource: grant.resource,
			}),
		);
	}
	return oauthError(
		c,
		"unsupported_grant_type",
		"authorization_code or refresh_token",
	);
});
