/**
 * Who a request is from. Tillia signs people in itself, in one of two modes
 * (config.ts `authMode`): its own accounts (local.ts) or any OpenID Connect
 * provider (oidc.ts). Either way the browser holds tillia's own session
 * cookie (session.ts), and MCP clients get tillia's own OAuth tokens
 * (oauth.ts).
 *
 * A request is authenticated by, in order:
 * - `Authorization: Bearer tillia_at_…`, an access token tillia issued;
 * - in OIDC mode, `Authorization: Bearer <JWT>` from the provider, for this
 *   origin, of someone who signed in before;
 * - the session cookie, on safe methods or from tillia's own pages (Origin).
 * The personal key (`tillia_sk_…`) is none of these: it works only where a
 * route takes it (routes/cron.ts).
 */
import { type Context, Hono, type MiddlewareHandler } from "hono";
import { authMode, origin } from "../config";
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

async function bearerUser(token: string) {
	if (token.startsWith(ACCESS_PREFIX)) {
		const id = await accessTokenUserId(token);
		return id ? userById(id) : undefined;
	}
	if (provider && token.split(".").length === 3) {
		const id = await provider.bearerUserId(token).catch(() => undefined);
		return id ? userById(id) : undefined;
	}
	return undefined;
}

async function authenticate(c: Context): Promise<User | Denied> {
	const authorization = c.req.header("authorization");
	if (authorization) {
		// Bearer tokens carry no ambient credential, so no Origin check.
		const [scheme, token] = authorization.split(" ");
		const user =
			scheme?.toLowerCase() === "bearer" && token
				? await bearerUser(token)
				: undefined;
		return user ?? deny(401, "invalid_token", "Invalid or expired token");
	}
	if (!sameOrigin(c))
		return deny(403, "bad_origin", "Cross-origin request refused");
	return (
		(await sessionUser(c)) ?? deny(401, "unauthenticated", "Not signed in")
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
			"Tillia",
			message,
			status === 401
				? {
						label: "Sign in",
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

export const requireUser: MiddlewareHandler<AuthEnv> = async (c, next) => {
	const result = await authenticate(c);
	if ("status" in result) return respond(c, result);
	c.set("user", result);
	return next();
};

/**
 * requireUser for /mcp: a bearer token only. The session cookie doesn't
 * count, so a page can't drive someone's MCP tools, and a request with no
 * token gets the 401 an MCP client starts OAuth from.
 */
export const requireBearer: MiddlewareHandler<AuthEnv> = async (c, next) => {
	if (!c.req.header("authorization"))
		return respond(c, deny(401, "unauthenticated", "Sign in with OAuth"));
	return requireUser(c, next);
};

/** requireUser, then local mode's owner only (403). */
export const requireOwner: MiddlewareHandler<AuthEnv> = async (c, next) => {
	const result = await authenticate(c);
	if ("status" in result) return respond(c, result);
	if (!result.owner)
		return respond(c, deny(403, "forbidden", "The owner only"));
	c.set("user", result);
	return next();
};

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
				{ error: "bad_origin", message: "Cross-origin request refused" },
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
		if (!user) return respond(c, deny(401, "unauthenticated", "Not signed in"));
		const checked = await checkAuthorization(new URL(c.req.url).searchParams);
		if (!checked.ok)
			return c.json(
				{
					error: "invalid_request",
					message:
						"fatal" in checked
							? checked.fatal
							: "This request can't be allowed",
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
				{ error: "bad_origin", message: "Cross-origin request refused" },
				403,
			);
		const user = await sessionUser(c);
		if (!user) return respond(c, deny(401, "unauthenticated", "Not signed in"));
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
							? checked.fatal
							: "This request can't be allowed",
				},
				400,
			);
		return c.json({
			redirect: await decide(checked.request, user, body?.allow === true),
		});
	})
	.route("/", oauthRoutes);

export { authRoutes };
