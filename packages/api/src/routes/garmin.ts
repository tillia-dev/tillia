import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { describeRoute, validator } from "hono-openapi";
import { z } from "zod";
import { db } from "../db";
import * as schema from "../db/schema";
import { translatorOf } from "../i18n";
import { GarminClient } from "../lib/garmin/sdk";
import { garminAvailable } from "../lib/garmin/service";
import { enqueueCatchUp, enqueueImport } from "../lib/jobs";
import { purgeLeftovers, removeIntegration } from "../lib/remove-integration";
import { NOT_TRIED_YET } from "../lib/sync-status";
import { decrypt, encrypt } from "../utils/crypto";

const SIGN_IN_FAILURES = {
	// Not a 401: the web app takes any 401 from /api as its own session gone.
	refused: {
		status: 422,
		error: "integrations.garminRefused",
	},
	unavailable: {
		status: 502,
		error: "integrations.garminDown",
	},
} as const;

const app = new Hono();

export default app
	.post(
		"/connect",
		describeRoute({
			tags: ["Garmin"],
			summary: "Connect or reconnect Garmin",
			description:
				"Signs in to Garmin with these credentials and queues the history import. When already connected it is a reconnect: the new credentials replace the old ones, the data is kept and only what is missing is imported (from `startDate`, when given).",
			responses: {
				200: { description: "Reconnected" },
				201: { description: "Connected" },
				422: {
					description: "Garmin refused the sign-in; nothing changed",
				},
				502: {
					description:
						"Garmin couldn't be reached or is limiting sign-ins; nothing changed",
				},
				503: { description: "Garmin is not available on this server" },
			},
		}),
		validator(
			"json",
			z.object({
				email: z.email(),
				password: z.string().min(1),
				startDate: z.iso
					.date()
					.optional()
					.describe(
						"Don't import further back than this date; without it, the import walks back until 12 months in a row bring nothing",
					),
			}),
		),
		async (c) => {
			if (!garminAvailable())
				return c.json(
					{ error: translatorOf(c)("integrations.garminUnavailable") },
					503,
				);
			const userId = c.var.user.id;
			const data = c.req.valid("json");

			const [integration] = await db
				.select()
				.from(schema.integrations)
				.where(
					and(
						eq(schema.integrations.vendor, "garmin"),
						eq(schema.integrations.userId, userId),
					),
				)
				.limit(1);

			const credentials = {
				garminEmail: encrypt(data.email),
				garminPassword: encrypt(data.password),
			};
			const client = new GarminClient();

			// A reconnect: the same row, so everything it brought in stays. What
			// is stored is replaced without being read (the key may have changed).
			if (integration) {
				const outcome = await client.signIn(
					integration.id,
					data.email,
					data.password,
				);
				if (outcome !== "ok") {
					const { error, status } = SIGN_IN_FAILURES[outcome];
					return c.json({ error: translatorOf(c)(error) }, status);
				}
				const [updated] = await db
					.update(schema.integrations)
					.set({ ...credentials, ...NOT_TRIED_YET })
					.where(
						and(
							eq(schema.integrations.id, integration.id),
							eq(schema.integrations.userId, userId),
						),
					)
					.returning();
				// Removed while Garmin was answering: the new session goes too.
				if (!updated) {
					await purgeLeftovers(integration);
					return c.json(
						{ error: translatorOf(c)("integrations.notSaved") },
						500,
					);
				}
				await enqueueCatchUp(updated, data.startDate);
				return c.json({ message: "Garmin reconnected" }, 200);
			}

			// The integration's id names her account to the Garmin service,
			// so it exists first; a sign-in Garmin refuses takes it away again.
			const [created] = await db
				.insert(schema.integrations)
				.values({ vendor: "garmin", ...credentials, userId })
				.returning();
			if (!created)
				return c.json({ error: translatorOf(c)("integrations.notSaved") }, 500);

			const outcome = await client.signIn(
				created.id,
				data.email,
				data.password,
			);
			if (outcome !== "ok") {
				// Only what is under this id: a refused sign-in takes no data.
				await purgeLeftovers(created);
				const { error, status } = SIGN_IN_FAILURES[outcome];
				return c.json({ error: translatorOf(c)(error) }, status);
			}

			// The history import runs in the background (lib/jobs.ts): it can
			// take minutes, and connecting shouldn't wait for it.
			await enqueueImport(created, data.startDate);

			return c.json({ message: "Garmin connected" }, 201);
		},
	)
	// `available`: whether this server runs (or reaches) a garmin service at
	// all; without one, Garmin can't be connected or synced.
	.get(
		"/status",
		describeRoute({ tags: ["Garmin"], summary: "Garmin connection status" }),
		async (c) => {
			const userId = c.var.user.id;
			const available = garminAvailable();

			const [integration] = await db
				.select()
				.from(schema.integrations)
				.where(
					and(
						eq(schema.integrations.vendor, "garmin"),
						eq(schema.integrations.userId, userId),
					),
				)
				.limit(1);

			if (!integration) {
				return c.json({ available, connected: false });
			}

			try {
				if (!integration.garminEmail) throw new Error("no Garmin email stored");
				const email = decrypt(integration.garminEmail);
				return c.json({
					available,
					connected: true,
					email: `${email.slice(0, 3)}***${email.slice(email.indexOf("@"))}`,
				});
			} catch {
				return c.json({ available, connected: true, email: "***" });
			}
		},
	)
	.delete(
		"/disconnect",
		describeRoute({
			tags: ["Garmin"],
			summary: "Disconnect Garmin",
			description:
				"Removes the caller's Garmin integration with everything it brought in and its saved session.",
		}),
		async (c) => {
			const userId = c.var.user.id;

			const connected = await db
				.select()
				.from(schema.integrations)
				.where(
					and(
						eq(schema.integrations.vendor, "garmin"),
						eq(schema.integrations.userId, userId),
					),
				);
			for (const integration of connected) await removeIntegration(integration);

			return c.json({ message: "Garmin disconnected" });
		},
	);
