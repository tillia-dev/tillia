/**
 * OIDC mode: any OpenID Connect provider signs people in (authorization
 * code + PKCE, endpoints and algorithms from its discovery document, through
 * openid-client). Tillia keeps nothing of the provider's but who it said
 * the person is: its own session cookie does the rest. A first sign-in makes
 * the `users` row, its id the provider's `sub`.
 *
 * The provider's access tokens are also accepted as Bearer tokens (MCP, API)
 * when they are JWTs its JWKS verifies, with `aud` = tillia's origin and a
 * `sub` that has signed in before: an MCP gateway that holds the provider's
 * tokens can call tillia for its users.
 */
import { eq } from "drizzle-orm";
import type { Context } from "hono";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from "jose";
import * as client from "openid-client";
import { type AuthMode, encryptionKey, origin } from "../config";
import { db } from "../db";
import * as schema from "../db/schema";
import { localeOf, translatorOf } from "../i18n";
import { hashApiKey } from "../lib/api-key";
import { generateApiKey } from "../utils/id";
import { nameFromEmail } from "./name";
import { page, safeReturnTo, sha256 } from "./page";
import { cookieBase, cookiePrefix, startSession } from "./session";

type Oidc = Extract<AuthMode, { kind: "oidc" }>;

/** How long a sign-in may take between /auth/login and the callback, in seconds. */
const LOGIN_TTL = 10 * 60;
/** Allowed clock skew between the provider and tillia, in seconds. */
const CLOCK_TOLERANCE = 30;
const loginCookie = `${cookiePrefix}tillia_oidc`;
const redirectUri = `${origin}/auth/callback`;
// Its own key, derived: the login cookie never shares ENCRYPTION_KEY itself.
const loginKey = sha256(`tillia oidc login cookie:${encryptionKey}`);

/** The provider couldn't be reached or answered nonsense: try again later. */
export class Unavailable extends Error {}

export function oidc(mode: Oidc) {
	let discovered: Promise<client.Configuration> | undefined;
	let jwks: JWTVerifyGetKey | undefined;

	/** The provider's metadata, discovered once; a failed discovery is retried next time. */
	function provider() {
		discovered ??= (async () => {
			const issuer = new URL(mode.issuer);
			const insecure = issuer.protocol === "http:";
			const found = await client.discovery(
				issuer,
				mode.clientId,
				undefined,
				undefined,
				{
					execute: insecure ? [client.allowInsecureRequests] : [],
					timeout: 10,
				},
			);
			const metadata = found.serverMetadata();
			// client_secret_basic is OAuth's default; _post only for a
			// provider that says it takes nothing else.
			const methods = metadata.token_endpoint_auth_methods_supported;
			const auth =
				!methods || methods.includes("client_secret_basic")
					? client.ClientSecretBasic(mode.clientSecret)
					: client.ClientSecretPost(mode.clientSecret);
			const config = new client.Configuration(
				metadata,
				mode.clientId,
				mode.clientSecret,
				auth,
			);
			if (insecure) client.allowInsecureRequests(config);
			config.timeout = 10;
			return config;
		})().catch((err) => {
			discovered = undefined;
			throw new Unavailable(`OIDC discovery at ${mode.issuer}: ${err}`);
		});
		return discovered;
	}

	/** GET /auth/login: off to the provider, back at /auth/callback. */
	async function login(c: Context) {
		const t = translatorOf(c);
		const returnTo = safeReturnTo(c.req.query("returnTo"), origin);
		let config: client.Configuration;
		try {
			config = await provider();
		} catch (err) {
			console.error(String(err));
			return c.html(
				page(
					localeOf(c),
					"Tillia",
					t("auth.providerDown", { name: mode.name }),
					{
						label: t("auth.tryAgain"),
						href: `/auth/login?returnTo=${encodeURIComponent(returnTo)}`,
					},
				),
				503,
			);
		}
		const state = client.randomState();
		const nonce = client.randomNonce();
		const verifier = client.randomPKCECodeVerifier();
		await setSignedCookie(
			c,
			loginCookie,
			JSON.stringify({ state, nonce, verifier, returnTo }),
			loginKey,
			{ ...cookieBase, maxAge: LOGIN_TTL },
		);
		const url = client.buildAuthorizationUrl(config, {
			redirect_uri: redirectUri,
			scope: mode.scopes,
			state,
			nonce,
			code_challenge: await client.calculatePKCECodeChallenge(verifier),
			code_challenge_method: "S256",
		});
		return c.redirect(url.href, 302);
	}

	/** GET /auth/callback: the provider's answer becomes a tillia session. */
	async function callback(c: Context) {
		const t = translatorOf(c);
		const raw = await getSignedCookie(c, loginKey, loginCookie);
		deleteCookie(c, loginCookie, cookieBase);
		const login = raw ? parseLogin(raw) : undefined;
		const fail = (status: 400 | 502 | 503, message: string) =>
			c.html(
				page(localeOf(c), "Tillia", message, {
					label: t("auth.tryAgain"),
					href: `/auth/login?returnTo=${encodeURIComponent(login?.returnTo ?? "/")}`,
				}),
				status,
			);
		if (!login) return fail(400, t("auth.expired"));
		const error = c.req.query("error");
		if (error) return fail(400, t("auth.refused", { name: mode.name, error }));

		let config: client.Configuration;
		try {
			config = await provider();
		} catch (err) {
			console.error(String(err));
			return fail(503, t("auth.providerDown", { name: mode.name }));
		}
		let claims: client.IDToken;
		let accessToken: string;
		try {
			// The URL the provider redirected to, as the browser saw it (a
			// reverse proxy may have changed scheme and host on the way).
			const here = new URL(c.req.url);
			const tokens = await client.authorizationCodeGrant(
				config,
				new URL(here.pathname + here.search, origin),
				{
					pkceCodeVerifier: login.verifier,
					expectedState: login.state,
					expectedNonce: login.nonce,
					idTokenExpected: true,
				},
			);
			const idClaims = tokens.claims();
			if (!idClaims) throw new Error("no ID token");
			claims = idClaims;
			accessToken = tokens.access_token;
		} catch (err) {
			console.error("OIDC callback:", err);
			return fail(502, t("auth.unverified", { name: mode.name }));
		}
		let { email, name } = claims as { email?: unknown; name?: unknown };
		if (typeof email !== "string") {
			// Some providers keep the profile out of the ID token.
			try {
				const info = await client.fetchUserInfo(
					config,
					accessToken,
					claims.sub,
				);
				email = info.email;
				name ??= info.name;
			} catch (err) {
				console.error("OIDC userinfo:", err);
			}
		}
		const profile = {
			email: typeof email === "string" ? email : "",
			name:
				typeof name === "string" && name
					? name
					: typeof email === "string"
						? nameFromEmail(email)
						: claims.sub,
		};
		await db
			.insert(schema.users)
			.values({
				id: claims.sub,
				...profile,
				// Passwords are the provider's; the column is local mode's.
				password: "",
				// A key nobody is shown: the profile page makes one to use.
				apiKeyHash: hashApiKey(generateApiKey()),
			})
			.onConflictDoUpdate({ target: schema.users.id, set: profile });
		await startSession(c, claims.sub);
		return c.redirect(safeReturnTo(login.returnTo, origin), 302);
	}

	/**
	 * The user id behind a provider-issued access token: a JWT its JWKS
	 * verifies (whatever algorithm its keys use), from its issuer, for this
	 * origin, from someone who has signed in to tillia. Undefined otherwise.
	 */
	async function bearerUserId(token: string) {
		const metadata = (await provider()).serverMetadata();
		if (!metadata.jwks_uri) return undefined;
		jwks ??= createRemoteJWKSet(new URL(metadata.jwks_uri), {
			timeoutDuration: 10_000,
		});
		try {
			const { payload } = await jwtVerify(token, jwks, {
				issuer: metadata.issuer,
				audience: origin,
				requiredClaims: ["sub", "exp"],
				clockTolerance: CLOCK_TOLERANCE,
			});
			const [known] = await db
				.select({ id: schema.users.id })
				.from(schema.users)
				.where(eq(schema.users.id, String(payload.sub)))
				.limit(1);
			return known?.id;
		} catch {
			return undefined;
		}
	}

	return { login, callback, bearerUserId };
}

type Login = {
	state: string;
	nonce: string;
	verifier: string;
	returnTo: string;
};

function parseLogin(raw: string): Login | undefined {
	try {
		const v = JSON.parse(raw) as Record<string, unknown>;
		return typeof v.state === "string" &&
			typeof v.nonce === "string" &&
			typeof v.verifier === "string" &&
			typeof v.returnTo === "string"
			? (v as Login)
			: undefined;
	} catch {
		return undefined;
	}
}
