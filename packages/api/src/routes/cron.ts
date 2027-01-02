import dayjs from "dayjs";
import { and, eq, ne, sql } from "drizzle-orm";
import { Hono } from "hono";
import { describeRoute, validator } from "hono-openapi";
import { z } from "zod";
import type { AuthEnv } from "../auth";
import { db } from "../db";
import * as schema from "../db/schema";
import { translatorOf } from "../i18n";
import { requirePersonalKey, requireUser } from "../lib/auth";
import { syncAndRecord, unexpected } from "../lib/sync";
import { syncErrorMessage } from "../lib/sync-status";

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
					if (!integration) {
						results.push({
							source: vendor,
							status: "error",
							error: translatorOf(c)("integrations.notFound"),
						});
						continue;
					}
					const { imported, failure } = await syncAndRecord(integration, from);
					results.push({
						source: vendor,
						status: failure ? "error" : "success",
						imported,
						error:
							failure &&
							syncErrorMessage(vendor, failure.code, translatorOf(c)),
					});
				} catch (e) {
					console.error(`sync: ${vendor}: ${unexpected(e).detail}`);
					results.push({
						source: vendor,
						status: "error",
						error: syncErrorMessage(vendor, "unexpected", translatorOf(c)),
					});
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
						// What the member typed in has nothing to sync.
						ne(schema.integrations.vendor, "manual"),
						eq(schema.integrations.userId, user.id),
					),
				)
				.limit(1);

			if (!integration) {
				return c.json({ error: translatorOf(c)("integrations.notFound") }, 404);
			}

			if (integration.vendor === "whoop")
				return c.json(
					{ error: translatorOf(c)("integrations.whoopNotSynced") },
					500,
				);

			const { failure, ...counts } = await syncAndRecord(
				integration,
				startDate
					? dayjs(startDate).toDate()
					: dayjs().subtract(1, "week").toDate(),
				startDate,
			);
			return failure
				? c.json(
						{
							...counts,
							error: syncErrorMessage(
								integration.vendor,
								failure.code,
								translatorOf(c),
							),
						},
						500,
					)
				: c.json(counts, 200);
		},
	);
