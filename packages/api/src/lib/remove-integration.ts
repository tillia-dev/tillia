import { and, eq, inArray, or } from "drizzle-orm";
import { db } from "../db";
import * as schema from "../db/schema";
import { forgetGarminAccount } from "./garmin/accounts";

type Integration = Pick<
	typeof schema.integrations.$inferSelect,
	"id" | "userId" | "vendor"
>;

/**
 * The integration and what came with it, in one transaction, only ever the
 * owner's rows. `byVendor` also takes the rows that name the vendor but not
 * this integration.
 */
function deleteData(
	{ id, userId, vendor }: Integration,
	{ byVendor }: { byVendor: boolean },
) {
	const activities = and(
		eq(schema.activities.userId, userId),
		// Only Garmin writes activities, and older versions left some under
		// the ids of integrations long removed.
		byVendor && vendor === "garmin"
			? undefined
			: eq(schema.activities.integrationId, id),
	);
	// bun:sqlite transactions are synchronous: every statement runs here.
	db.transaction((tx) => {
		tx.delete(schema.activityDetails)
			.where(
				inArray(
					schema.activityDetails.activityId,
					tx
						.select({ id: schema.activities.id })
						.from(schema.activities)
						.where(activities),
				),
			)
			.run();
		tx.delete(schema.activities).where(activities).run();
		tx.delete(schema.observations)
			.where(
				and(
					eq(schema.observations.userId, userId),
					or(
						eq(schema.observations.integrationId, id),
						byVendor ? eq(schema.observations.source, vendor) : undefined,
					),
				),
			)
			.run();
		for (const table of [schema.sleepNights, schema.jobs])
			tx.delete(table)
				.where(and(eq(table.userId, userId), eq(table.integrationId, id)))
				.run();
		tx.delete(schema.integrations)
			.where(
				and(
					eq(schema.integrations.userId, userId),
					eq(schema.integrations.id, id),
				),
			)
			.run();
	});
}

/** Removes an integration, everything it brought in and its saved session. */
export async function removeIntegration(integration: Integration) {
	deleteData(integration, { byVendor: true });
	if (integration.vendor === "garmin")
		await forgetGarminAccount(integration.id);
}

/**
 * What a sync wrote after its integration was removed under it. Strictly by
 * id: a new connection's rows must survive.
 */
export async function purgeLeftovers(integration: Integration) {
	deleteData(integration, { byVendor: false });
	if (integration.vendor === "garmin")
		await forgetGarminAccount(integration.id);
}
