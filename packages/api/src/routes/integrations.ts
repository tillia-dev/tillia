import { and, desc, eq, inArray, ne, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { describeRoute, validator } from "hono-openapi";
import { z } from "zod";
import { db } from "../db";
import * as schema from "../db/schema";
import { type Translator, tell, translatorOf } from "../i18n";
import { enqueueImport } from "../lib/jobs";
import { removeIntegration } from "../lib/remove-integration";
import { alertDue, syncState } from "../lib/sync-status";

/** A history import as the web app reads it: where it is, not how it runs. */
const importState = (t: Translator, job: typeof schema.jobs.$inferSelect) => ({
	status: job.status,
	cursor: job.cursor,
	imported: job.imported,
	error: tell(t, job.error),
	finishedAt: job.finishedAt,
});

/** The caller's latest import job of each integration, newest first. */
async function latestImports(userId: string, integrationIds: string[]) {
	const jobs = await db
		.select()
		.from(schema.jobs)
		.where(
			and(
				eq(schema.jobs.userId, userId),
				eq(schema.jobs.kind, "import"),
				inArray(schema.jobs.integrationId, integrationIds),
			),
		)
		.orderBy(desc(schema.jobs.createdAt), desc(sql`rowid`));
	const latest = new Map<string, typeof schema.jobs.$inferSelect>();
	for (const job of jobs)
		if (!latest.has(job.integrationId)) latest.set(job.integrationId, job);
	return latest;
}

const app = new Hono();

export default app
	.get(
		"/",
		describeRoute({ tags: ["Integrations"], summary: "List integrations" }),
		async (c) => {
			const userId = c.var.user.id;
			const t = translatorOf(c);

			// Named columns only: the rows also hold the Withings tokens and the
			// Garmin email and password, which no response may carry.
			const integrations = await db
				.select({
					id: schema.integrations.id,
					vendor: schema.integrations.vendor,
					expiresAt: schema.integrations.expiresAt,
					createdAt: schema.integrations.createdAt,
					lastSyncAttemptAt: schema.integrations.lastSyncAttemptAt,
					lastSyncSuccessAt: schema.integrations.lastSyncSuccessAt,
					syncFailingSince: schema.integrations.syncFailingSince,
					syncError: schema.integrations.syncError,
				})
				.from(schema.integrations)
				.where(
					and(
						eq(schema.integrations.userId, userId),
						// What the member typed in isn't an integration to list.
						ne(schema.integrations.vendor, "manual"),
					),
				);

			// The newest row written is when data last arrived (and, for WHOOP,
			// which only has uploads, when it last synced). Two grouped queries
			// rather than one per integration.
			const [observationSyncs, activitySyncs] = await Promise.all([
				db
					.select({
						integrationId: schema.observations.integrationId,
						source: schema.observations.source,
						lastAt: sql<number | null>`max(${schema.observations.createdAt})`,
					})
					.from(schema.observations)
					.where(eq(schema.observations.userId, userId))
					.groupBy(
						schema.observations.integrationId,
						schema.observations.source,
					),
				db
					.select({
						integrationId: schema.activities.integrationId,
						lastAt: sql<number | null>`max(${schema.activities.createdAt})`,
					})
					.from(schema.activities)
					.where(eq(schema.activities.userId, userId))
					.groupBy(schema.activities.integrationId),
			]);

			const imports = await latestImports(
				userId,
				integrations.map((i) => i.id),
			);

			return c.json(
				integrations.map((row) => {
					const {
						lastSyncAttemptAt,
						lastSyncSuccessAt,
						syncFailingSince,
						syncError,
						...integration
					} = row;
					const seconds = [
						// Rows written before integrationId was recorded consistently are
						// still attributable by vendor, the same fallback the delete uses.
						...observationSyncs
							.filter(
								(r) =>
									r.integrationId === integration.id ||
									r.source === integration.vendor,
							)
							.map((r) => r.lastAt),
						...activitySyncs
							.filter((r) => r.integrationId === integration.id)
							.map((r) => r.lastAt),
					].filter((v): v is number => typeof v === "number");

					const job = imports.get(integration.id);
					const lastDataAt = seconds.length
						? new Date(Math.max(...seconds) * 1000)
						: null;
					return {
						...integration,
						// The last sync that worked, which a quiet day still is.
						lastSyncedAt:
							integration.vendor === "whoop" ? lastDataAt : lastSyncSuccessAt,
						lastDataAt,
						sync: syncState(row, t),
						// Failing for long enough to say so on Home.
						syncAlert: alertDue(syncFailingSince),
						// The latest history import; null for one never queued (WHOOP).
						import: job ? importState(t, job) : null,
					};
				}),
			);
		},
	)
	.post(
		"/:vendor/import",
		describeRoute({
			tags: ["Integrations"],
			summary: "Import an integration's history",
			description:
				"Queues the import of the caller's Garmin or Withings history: one month at a time from this month back, until 12 months in a row bring nothing (or `startDate`). One already queued or running is returned as it is. Its progress is `import` in the integrations list.",
			responses: {
				202: { description: "Queued, or already running" },
				400: { description: "WHOOP is imported from an export" },
				404: { description: "No such integration" },
			},
		}),
		validator(
			"param",
			z.object({ vendor: z.enum(["withings", "garmin", "whoop"]) }),
		),
		validator(
			"json",
			z.object({
				startDate: z.iso
					.date()
					.optional()
					.describe("Don't import further back than this date (YYYY-MM-DD)"),
			}),
		),
		async (c) => {
			const userId = c.var.user.id;
			const { vendor } = c.req.valid("param");
			const { startDate } = c.req.valid("json");

			if (vendor === "whoop")
				return c.json(
					{ error: translatorOf(c)("integrations.whoopNotSynced") },
					400,
				);

			const [integration] = await db
				.select({ id: schema.integrations.id })
				.from(schema.integrations)
				.where(
					and(
						eq(schema.integrations.userId, userId),
						eq(schema.integrations.vendor, vendor),
					),
				)
				.limit(1);
			if (!integration)
				return c.json({ error: translatorOf(c)("integrations.notFound") }, 404);

			const active = (await latestImports(userId, [integration.id])).get(
				integration.id,
			);
			if (active && (active.status === "queued" || active.status === "running"))
				return c.json({ import: importState(translatorOf(c), active) }, 202);

			const job = await enqueueImport(
				{ id: integration.id, userId },
				startDate,
			);
			return c.json(
				{ import: job ? importState(translatorOf(c), job) : null },
				202,
			);
		},
	)
	.delete(
		"/:id",
		describeRoute({
			tags: ["Integrations"],
			summary: "Remove an integration",
			description:
				"Removes the caller's integration, by id or vendor name, with everything it brought in (readings, activities, sleep nights, imports) and, for Garmin, its saved session.",
			responses: {
				200: { description: "Removed" },
				404: { description: "No such integration" },
			},
		}),
		async (c) => {
			const userId = c.var.user.id;
			const integrationId = c.req.param("id");

			const [integration] = await db
				.select({
					id: schema.integrations.id,
					vendor: schema.integrations.vendor,
				})
				.from(schema.integrations)
				.where(
					and(
						eq(schema.integrations.userId, userId),
						or(
							eq(schema.integrations.id, integrationId),
							// The segment is either an id or a vendor name.
							sql`${schema.integrations.vendor} = ${integrationId}`,
						),
					),
				)
				.limit(1);

			if (!integration) {
				return c.json(
					{
						success: false,
					},
					404,
				);
			}

			await removeIntegration({ ...integration, userId });

			return c.json({
				success: true,
				deleted: integration,
			});
		},
	);
