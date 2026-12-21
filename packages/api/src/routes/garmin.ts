import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { describeRoute, validator } from "hono-openapi";
import { z } from "zod";
import { db } from "../db";
import * as schema from "../db/schema";
import { GarminClient } from "../lib/garmin/sdk";
import { garminAvailable } from "../lib/garmin/service";
import { enqueueImport } from "../lib/jobs";
import { decrypt, encrypt } from "../utils/crypto";

const app = new Hono();

export default app
	.post(
		"/connect",
		describeRoute({ tags: ["Garmin"], summary: "Connect Garmin" }),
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
				return c.json({ error: "Garmin is not available on this server" }, 503);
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

			if (integration) {
				return c.json({ error: "User already connected" }, 400);
			}

			// The integration's id names her account to the Garmin service,
			// so it exists first; a sign-in Garmin refuses takes it away again.
			const [created] = await db
				.insert(schema.integrations)
				.values({
					vendor: "garmin",
					garminEmail: encrypt(data.email),
					garminPassword: encrypt(data.password),
					userId: userId,
				})
				.returning();
			if (!created)
				return c.json({ error: "Could not save the integration" }, 500);

			const auth = await new GarminClient().authenticate(created);
			if (auth.isErr()) {
				console.error("Garmin connect:", auth.error);
				await db
					.delete(schema.integrations)
					.where(eq(schema.integrations.id, created.id));
				return c.json(
					{ error: "Garmin refused the sign-in: check the email and password" },
					401,
				);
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
		describeRoute({ tags: ["Garmin"], summary: "Disconnect Garmin" }),
		async (c) => {
			const userId = c.var.user.id;

			await db
				.delete(schema.integrations)
				.where(
					and(
						eq(schema.integrations.vendor, "garmin"),
						eq(schema.integrations.userId, userId),
					),
				);

			return c.json({ message: "Garmin disconnected" });
		},
	);
