import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { requireUser } from "../lib/auth";
import { readerConfigured } from "../lib/documents";
import { garminAvailable } from "../lib/garmin/service";

const app = new Hono();

// What this install has set up, so the web app can say what's missing (and
// link to its setup page) instead of offering a button that fails. Booleans
// only: never a value from the environment.
export default app.get(
	"/",
	describeRoute({ tags: ["Instance"], summary: "What this server has set up" }),
	requireUser,
	(c) =>
		c.json({
			withings: Boolean(
				Bun.env.WITHINGS_CLIENT_ID && Bun.env.WITHINGS_CLIENT_SECRET,
			),
			garmin: garminAvailable(),
			// An uploaded export: nothing to set up.
			whoop: true,
			documentAi: readerConfigured(),
		}),
);
