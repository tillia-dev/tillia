import { Hono } from "hono";
import { describeRoute, validator } from "hono-openapi";
import { z } from "zod";
import { requireAuth } from "../auth";
import { doNotTrack, updateCheck } from "../config";
import { requireUser } from "../lib/auth";
import { readerConfigured } from "../lib/documents";
import { garminAvailable } from "../lib/garmin/service";
import { newVersion, version } from "../lib/update-check";
import {
	chooseUsage,
	usageChoice,
	usageChosen,
	usageReport,
} from "../lib/usage-report";

const app = new Hono();

// The owner in the web app. An app they connected acts as them elsewhere, but
// can't say yes for them.
const ownerInPerson = requireAuth(["session"], { owner: true });

// What this install has set up, so the web app can say what's missing (and
// link to its setup page) instead of offering a button that fails, and which
// version it runs. Never a value from the environment.
export default app
	.get(
		"/",
		describeRoute({
			tags: ["Instance"],
			summary: "What this server has set up",
		}),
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
				version,
				updateCheck,
				// The check then doesn't count this server (TILLIA_DO_NOT_TRACK).
				doNotTrack,
				// The latest release when it's newer than this one, else null.
				newVersion: newVersion(),
			}),
	)
	// The report about this install (lib/usage-report.ts): the owner's to allow,
	// and to read before they do. With OpenID Connect there is no owner Tillia
	// knows, so nobody is asked and nothing is sent.
	.get(
		"/usage-report",
		describeRoute({
			tags: ["Instance"],
			summary: "The daily usage report, and whether the owner allows it",
		}),
		ownerInPerson,
		async (c) =>
			c.json({
				// Null until they have answered.
				on: doNotTrack ? false : usageChoice(),
				// TILLIA_DO_NOT_TRACK: it can't be turned on here.
				doNotTrack,
				report: await usageReport(),
			}),
	)
	.put(
		"/usage-report",
		describeRoute({
			tags: ["Instance"],
			summary: "Allow the usage report, or stop it and delete what was sent",
			responses: {
				200: { description: "Saved" },
				400: { description: "Not true or false" },
				409: { description: "TILLIA_DO_NOT_TRACK is set" },
			},
		}),
		ownerInPerson,
		validator("json", z.object({ on: z.boolean() })),
		(c) => {
			const { on } = c.req.valid("json");
			if (on && doNotTrack)
				return c.json({ error: "TILLIA_DO_NOT_TRACK is set" }, 409);
			chooseUsage(on);
			usageChosen();
			return c.json({ ok: true });
		},
	);
