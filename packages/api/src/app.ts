import { type Context, Hono, type MiddlewareHandler } from "hono";
import { hc } from "hono/client";
import { logger } from "hono/logger";
import { describeRoute } from "hono-openapi";
import { authRoutes, requireBearer } from "./auth";
import { staticDir } from "./config";
import { requireUser } from "./lib/auth";
import { type Api, handleMcp } from "./mcp/server";
import activitiesRoute from "./routes/activities";
import cronRoute from "./routes/cron";
import cycleRoute from "./routes/cycle";
import documentsRoute from "./routes/documents";
import flagsRoute from "./routes/flags";
import garminRoute from "./routes/garmin";
import importRoute from "./routes/import";
import instanceRoute from "./routes/instance";
import integrationsRoute from "./routes/integrations";
import labsRoute from "./routes/labs";
import meRoute from "./routes/me";
import membersRoute from "./routes/members";
import notificationsRoute from "./routes/notifications";
import sleepRoute from "./routes/sleep";
import trendsRoute from "./routes/trends";
import withingsRoute from "./routes/withings";
import { spa } from "./static";

const api = new Hono().basePath("/api");

// Withings' callback carries a one-time code in its query: not for the log.
api.use(
	logger((line) =>
		console.log(line.replace(/([?&](?:code|state)=)[^&\s]*/g, "$1[hidden]")),
	),
);

// Not every /api route is behind a sign-in: /cron/:vendor takes a
// user's personal API key, /withings/callback is Withings redirecting the
// browser back (it checks the session itself, to answer with a redirect),
// and /import takes either.
export const routes = api
	.get(
		"/",
		describeRoute({ tags: ["Instance"], summary: "Health check" }),
		(c) => c.json({ health: "ok" }),
	)
	.use("/integrations/*", requireUser)
	.use("/trends/*", requireUser)
	.use("/garmin/*", requireUser)
	.use("/activities/*", requireUser)
	.use("/sleep/*", requireUser)
	.use("/cycle/*", requireUser)
	.use("/flags/*", requireUser)
	.use("/documents/*", requireUser)
	.use("/labs/*", requireUser)
	.use("/notifications/*", requireUser)
	.route("/me", meRoute)
	.route("/instance", instanceRoute)
	.route("/members", membersRoute)
	.route("/cron", cronRoute)
	.route("/integrations", integrationsRoute)
	.route("/trends", trendsRoute)
	.route("/withings", withingsRoute)
	.route("/garmin", garminRoute)
	.route("/import", importRoute)
	.route("/activities", activitiesRoute)
	.route("/sleep", sleepRoute)
	.route("/cycle", cycleRoute)
	.route("/flags", flagsRoute)
	.route("/documents", documentsRoute)
	.route("/labs", labsRoute)
	.route("/notifications", notificationsRoute);

export type AppType = typeof routes;

/**
 * The app's /api as a typed client, called in-process as the MCP caller:
 * their bearer token goes along, so it is authenticated and scoped exactly
 * like the web app's calls.
 */
const apiAs = (authorization: string): Api =>
	hc<AppType>("http://tillia.internal", {
		headers: { authorization },
		fetch: (input: string | URL | Request, init?: RequestInit) =>
			routes.request(input, init),
	});

/**
 * The MCP server. MCP clients sign in through tillia's OAuth (src/auth): a
 * member's access token gets every tool, scoped to them. There is no other
 * way in: a personal key or a shared key has no OAuth grant behind it.
 */
const mcp: MiddlewareHandler = (c, next) => requireBearer(c, next);

const mcpAsUser = (c: Context) =>
	handleMcp(c.req.raw, {
		user: c.var.user,
		api: apiAs(c.req.header("authorization") ?? ""),
	});

export const app = new Hono()
	.get("/health", (c) => c.json({ ok: true }))
	// /auth, /oauth and the OAuth metadata MCP clients start from.
	.route("/", authRoutes)
	.route("/", routes)
	// Both spellings: MCP clients are configured by hand, and Hono is strict.
	.all("/mcp", mcp, mcpAsUser)
	.all("/mcp/", mcp, mcpAsUser)
	// Unknown API and auth paths are errors, not the web app's index.html.
	.all("/api/*", (c) => c.json({ error: "Not found" }, 404))
	.all("/auth/*", (c) => c.json({ error: "Not found" }, 404))
	.all("/oauth/*", (c) => c.json({ error: "Not found" }, 404));

if (staticDir) app.on(["GET", "HEAD"], "*", spa(staticDir));
