import { and, eq, ne, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { db } from "../db";
import * as schema from "../db/schema";

const app = new Hono();

export default app
	.get(
		"/",
		describeRoute({ tags: ["Integrations"], summary: "List integrations" }),
		async (c) => {
			const userId = c.var.user.id;

			// Named columns only: the rows also hold the Withings tokens and the
			// Garmin email and password, which no response may carry.
			const integrations = await db
				.select({
					id: schema.integrations.id,
					vendor: schema.integrations.vendor,
					expiresAt: schema.integrations.expiresAt,
					createdAt: schema.integrations.createdAt,
				})
				.from(schema.integrations)
				.where(
					and(
						eq(schema.integrations.userId, userId),
						// What the member typed in isn't an integration to list.
						ne(schema.integrations.vendor, "manual"),
					),
				);

			// There is no lastSyncedAt column: a sync is only ever observable as the
			// rows it wrote, so the newest row's createdAt is the last sync. Two
			// grouped queries rather than one per integration.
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

			return c.json(
				integrations.map((integration) => {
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

					return {
						...integration,
						lastSyncedAt: seconds.length
							? new Date(Math.max(...seconds) * 1000)
							: null,
					};
				}),
			);
		},
	)
	.delete(
		"/:id",
		describeRoute({ tags: ["Integrations"], summary: "Remove an integration" }),
		async (c) => {
			const userId = c.var.user.id;
			const integrationId = c.req.param("id");

			const [deleted] = await db
				.delete(schema.integrations)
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
				.returning({
					id: schema.integrations.id,
					vendor: schema.integrations.vendor,
				});

			if (!deleted) {
				return c.json(
					{
						success: false,
					},
					404,
				);
			}

			// Delete observations by integrationId OR by source matching the vendor
			await db
				.delete(schema.observations)
				.where(
					and(
						eq(schema.observations.userId, userId),
						or(
							eq(schema.observations.integrationId, integrationId),
							eq(schema.observations.source, deleted.vendor),
						),
					),
				);

			// Its nights too: a WHOOP import's are nothing but what it stored.
			await db
				.delete(schema.sleepNights)
				.where(
					and(
						eq(schema.sleepNights.userId, userId),
						eq(schema.sleepNights.integrationId, deleted.id),
					),
				);

			return c.json({
				success: true,
				deleted,
			});
		},
	);
