/**
 * Who a request is from. Tillia signs people in itself, in one of two modes
 * (config.ts `authMode`): its own accounts (local.ts) or any OpenID Connect
 * provider (oidc.ts). Either way the browser holds tillia's own session
 * cookie (session.ts), and MCP clients get tillia's own OAuth tokens
 * (oauth.ts).
 *
 * Every guarded route names the credentials it accepts (`requireAuth`);
 * `credentials` below is the whole list, and the presets after it are the
 * combinations the routes use. A bearer token carries no ambient authority,
 * so it needs no Origin check; the session cookie does.
 */
import { type Context, Hono, type MiddlewareHandler } from "hono";
import { uniqueSymbol } from "hono-openapi";
import { authMode, origin } from "../config";
import { localeOf, translatorOf } from "../i18n";
import { userForApiKey } from "../lib/api-key";
import {
	acceptInvite,
	ensureOwner,
	login as localLogin,
	readInvite,
} from "./local";
import {
	ACCESS_PREFIX,
	accessTokenUserId,
	checkAuthorization,
	decide,
	oauthRoutes,
	resourceMetadataUrl,
} from "./oauth";
import { oidc } from "./oidc";
import { page, safeReturnTo } from "./page";
import {
	endSession,
	sameOrigin,
	sessionUser,
	type User,
	userById,
} from "./session";

export type { User };
export { ensureOwner };

/** Hono env for handlers behind `requireUser`: `c.var.user` is set. */
export type AuthEnv = { Variables: { user: User } };

const provider = authMode.kind === "oidc" ? oidc(authMode) : undefined;

type Denied = { status: 401 | 403; error: string; message: string };
const deny = (
	status: Denied["status"],
	error: string,
	message: string,
): Denied => ({
	status,
	error,
	message,
});

/**
 * The credentials Tillia accepts, each with how it's sent and checked. The
 * keys name the OpenAPI security schemes, so the API reference lists the
 * same ones a route enforces.
 */
export const credentials = {
	/** The browser's session cookie (session.ts), after sign-in. */
	session: {
		openapi: {
			type: "apiKey",
			in: "cookie",
			name: "__Host-tillia_session",
			description:
				"The web app's session cookie (`tillia_session` when ORIGIN is http). Counted on safe methods, or on writes from Tillia's own pages (Origin).",
		},
	},
	/** `Bearer tillia_at_…`: an access token from Tillia's OAuth server (oauth.ts). */
	accessToken: {
		openapi: {
			type: "http",
			scheme: "bearer",
			bearerFormat: "tillia_at_…",
			description:
				"An access token from Tillia's own OAuth server, as MCP clients get one.",
		},
		userId: (token: string) =>
			token.startsWith(ACCESS_PREFIX) ? accessTokenUserId(token) : undefined,
	},
	/** OIDC mode: `Bearer <JWT>` from the provider, for this origin, of a member. */
	providerToken: {
		openapi: {
			type: "http",
			scheme: "bearer",
			bearerFormat: "JWT",
			description:
				"OIDC mode only: the provider's access token, with `aud` = ORIGIN, of someone who has signed in before.",
		},
		userId: (token: string) =>
			provider && token.split(".").length === 3
				? provider.bearerUserId(token).catch(() => undefined)
				: undefined,
	},
	/** `Bearer tillia_sk_…`: a member's personal key (lib/api-key.ts), for scripts. */
	personalKey: {
		openapi: {
			type: "http",
			scheme: "bearer",
			bearerFormat: "tillia_sk_…",
			description:
				"A member's personal key, made on the profile page and shown once.",
		},
		userId: async (token: string) => (await userForApiKey(token))?.id,
	},
} as const;

export type Credential = keyof typeof credentials;

async function authenticate(
	c: Context,
	accept: readonly Credential[],
): Promise<User | Denied> {
	const t = translatorOf(c);
	const authorization = c.req.header("authorization");
	if (authorization) {
		const [scheme, token] = authorization.split(" ");
		if (scheme?.toLowerCase() === "bearer" && token)
			for (const name of accept) {
				if (name === "session") continue;
				const id = await credentials[name].userId(token);
				const user = id ? await userById(id) : undefined;
				if (user) return user;
			}
		return deny(401, "invalid_token", t("auth.badToken"));
	}
	if (!accept.includes("session"))
		return deny(401, "unauthenticated", t("auth.sendToken"));
	if (!sameOrigin(c)) return deny(403, "bad_origin", t("auth.crossOrigin"));
	return (
		(await sessionUser(c)) ??
		deny(401, "unauthenticated", t("auth.notSignedIn"))
	);
}

/** Browser navigations get a page, API calls get JSON. */
function respond(c: Context, { status, error, message }: Denied) {
	c.header("Cache-Control", "no-store");
	// RFC 9728 §5.1: tells an MCP client where to find the authorization server.
	if (status === 401)
		c.header(
			"WWW-Authenticate",
			`Bearer resource_metadata="${resourceMetadataUrl}"`,
		);
	if (c.req.header("sec-fetch-mode") !== "navigate")
		return c.json({ error, message }, status);
	const here = new URL(c.req.url);
	return c.html(
		page(
			localeOf(c),
			"Tillia",
			message,
			status === 401
				? {
						label: translatorOf(c)("auth.signIn"),
						// OIDC comes back here; the password form is the web app's.
						href: provider
							? `/auth/login?returnTo=${encodeURIComponent(here.pathname + here.search)}`
							: "/",
					}
				: undefined,
		),
		status,
	);
}

/**
 * The guard for a route: the caller must hold one of `accept`, and with
 * `owner`, be local mode's owner (403 otherwise). Sets `c.var.user`. It
 * also tells the API reference (hono-openapi) which schemes the route takes.
 */
export function requireAuth(
	accept: readonly Credential[],
	{ owner = false }: { owner?: boolean } = {},
): MiddlewareHandler<AuthEnv> {
	const guard: MiddlewareHandler<AuthEnv> = async (c, next) => {
		const result = await authenticate(c, accept);
		if ("status" in result) return respond(c, result);
		if (owner && !result.owner)
			return respond(
				c,
				deny(403, "forbidden", translatorOf(c)("auth.ownerOnly")),
			);
		c.set("user", result);
		return next();
	};
	return Object.assign(guard, {
		[uniqueSymbol]: {
			spec: {
				security: accept.map((name) => ({ [name]: [] })),
				responses: {
					401: { description: "No credential, or not a valid one" },
					...(owner || accept.includes("session")
						? { 403: { description: "Not allowed (Origin, or not the owner)" } }
						: {}),
				},
			},
		},
	});
}

/** A member, from the web app, an MCP client or a provider token. */
export const requireUser = requireAuth([
	"session",
	"accessToken",
	"providerToken",
]);

/**
 * requireUser for /mcp: a bearer token only. The session cookie doesn't
 * count, so a page can't drive someone's MCP tools, and a request with no
 * token gets the 401 an MCP client starts OAuth from.
 */
export const requireBearer = requireAuth(["accessToken", "providerToken"]);

/** requireUser, then local mode's owner only (403). */
export const requireOwner = requireAuth(
	["session", "accessToken", "providerToken"],
	{ owner: true },
);

/** A script with a member's personal key: their own integrations only. */
export const requirePersonalKey = requireAuth(["personalKey"]);

/** Uploads: from the web app, or a script with the personal key. */
export const requireUserOrPersonalKey = requireAuth([
	"session",
	"accessToken",
	"providerToken",
	"personalKey",
]);

const notHere = (c: Context) => c.json({ error: "Not found" }, 404);

/** Sign-in, sign-out, invites and the consent API, under /auth and /oauth. */
const authRoutes = new Hono<AuthEnv>()
	.use("/auth/*", async (c, next) => {
		await next();
		c.header("Cache-Control", "no-store");
	})
	// What the sign-in page offers.
	.get("/auth/config", (c) =>
		c.json(
			authMode.kind === "local"
				? { mode: "local" as const }
				: { mode: "oidc" as const, name: authMode.name },
		),
	)
	.get("/auth/me", requireUser, (c) => c.json(c.var.user))
	.post("/auth/logout", async (c) => {
		if (!sameOrigin(c))
			return c.json(
				{ error: "bad_origin", message: translatorOf(c)("auth.crossOrigin") },
				403,
			);
		await endSession(c);
		return c.body(null, 204);
	})
	// OIDC: off to the provider. Local: the web app's sign-in form.
	.get(
		"/auth/login",
		async (c): Promise<Response> =>
			provider
				? provider.login(c)
				: c.redirect(safeReturnTo(c.req.query("returnTo"), origin), 302),
	)
	.get(
		"/auth/callback",
		async (c): Promise<Response> =>
			provider ? provider.callback(c) : notHere(c),
	)
	.post(
		"/auth/login",
		async (c): Promise<Response> => (provider ? notHere(c) : localLogin(c)),
	)
	.get(
		"/auth/invites/:token",
		async (c): Promise<Response> => (provider ? notHere(c) : readInvite(c)),
	)
	.post(
		"/auth/invites/:token",
		async (c): Promise<Response> => (provider ? notHere(c) : acceptInvite(c)),
	)
	// The consent page: what is asking, then the person's answer. The session
	// only (no bearer): a client can't consent for itself.
	.get("/oauth/consent", async (c) => {
		const user = await sessionUser(c);
		if (!user)
			return respond(
				c,
				deny(401, "unauthenticated", translatorOf(c)("auth.notSignedIn")),
			);
		const checked = await checkAuthorization(new URL(c.req.url).searchParams);
		if (!checked.ok)
			return c.json(
				{
					error: "invalid_request",
					message:
						"fatal" in checked
							? translatorOf(c)(checked.fatal)
							: translatorOf(c)("auth.cantAllow"),
					redirect: "redirect" in checked ? checked.redirect : undefined,
				},
				400,
			);
		return c.json({
			client: checked.request.clientName,
			redirectTo: new URL(checked.request.redirectUri).origin,
		});
	})
	.post("/oauth/consent", async (c) => {
		if (!sameOrigin(c))
			return c.json(
				{ error: "bad_origin", message: translatorOf(c)("auth.crossOrigin") },
				403,
			);
		const user = await sessionUser(c);
		if (!user)
			return respond(
				c,
				deny(401, "unauthenticated", translatorOf(c)("auth.notSignedIn")),
			);
		const body = (await c.req.json().catch(() => null)) as {
			query?: unknown;
			allow?: unknown;
		} | null;
		const checked = await checkAuthorization(
			new URLSearchParams(String(body?.query ?? "")),
		);
		if (!checked.ok)
			return c.json(
				{
					error: "invalid_request",
					message:
						"fatal" in checked
							? translatorOf(c)(checked.fatal)
							: translatorOf(c)("auth.cantAllow"),
				},
				400,
			);
		return c.json({
			redirect: await decide(checked.request, user, body?.allow === true),
		});
	})
	.route("/", oauthRoutes);

export { authRoutes };
