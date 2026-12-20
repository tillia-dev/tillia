import dayjs from "dayjs";
import { and, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { describeRoute, validator } from "hono-openapi";
import { z } from "zod";
import type { AuthEnv } from "../auth";
import { db } from "../db";
import * as schema from "../db/schema";
import { requirePersonalKey, requireUser } from "../lib/auth";
import { syncIntegration } from "../lib/sync";

const app = new Hono<AuthEnv>();

export default app
	// The web app's Sync: the caller's own integrations, in-process (the key
	// is only a hash here, so there's none to call /:vendor with).
	.post(
		"/sync",
		describeRoute({ tags: ["Sync"], summary: "Sync my integrations" }),
		requireUser,
		async (c) => {
			const userId = c.var.user.id;
			const from = dayjs().subtract(1, "week").toDate();

			const results: {
				source: string;
				status: string;
				imported?: number | undefined;
				error?: string | undefined;
			}[] = [];

			for (const vendor of ["withings", "garmin"] as const) {
				try {
					const [integration] = await db
						.select()
						.from(schema.integrations)
						.where(
							and(
								eq(schema.integrations.vendor, vendor),
								eq(schema.integrations.userId, userId),
							),
						)
						.limit(1);
					const result = integration
						? await syncIntegration(integration, from)
						: { error: "Integration not found" };
					results.push({
						source: vendor,
						status: result.error ? "error" : "success",
						imported: result.imported,
						error: result.error,
					});
				} catch (e) {
					results.push({ source: vendor, status: "error", error: String(e) });
				}
			}

			return c.json({ results });
		},
	)
	.post(
		"/:vendor",
		describeRoute({
			tags: ["Sync"],
			summary: "Sync one integration with a personal key",
		}),
		requirePersonalKey,
		validator(
			"query",
			z.object({
				startDate: z
					.string()
					.optional()
					.describe(
						"Sync from this date (YYYY-MM-DD); without it, the last week",
					),
			}),
		),
		async (c) => {
			const user = c.var.user;
			const vendor = c.req.param("vendor");
			const startDate = c.req.query("startDate");

			const [integration] = await db
				.select()
				.from(schema.integrations)
				.where(
					and(
						// vendor is a URL segment; an unknown one matches no integration.
						sql`${schema.integrations.vendor} = ${vendor}`,
						eq(schema.integrations.userId, user.id),
					),
				)
				.limit(1);

			if (!integration) {
				return c.json({ error: "Integration not found" }, 404);
			}

			const result = await syncIntegration(
				integration,
				startDate
					? dayjs(startDate).toDate()
					: dayjs().subtract(1, "week").toDate(),
				startDate,
			);
			return c.json(result, result.error ? 500 : 200);
		},
	);
