import dayjs from "dayjs";
import { sql } from "drizzle-orm";
import { db } from "../db";
import * as schema from "../db/schema";
import { GarminClient } from "./garmin/sdk";
import { WithingsClient } from "./withings/sdk";

type Integration = typeof schema.integrations.$inferSelect;

export type SyncResult = {
	imported?: number | undefined;
	activities?: number | undefined;
	activitiesError?: string | undefined;
	error?: string | undefined;
};

/**
 * One integration's sync since `from`. Garmin's activities are keyed and
 * range-resolved independently of the observation import, so a failure there
 * doesn't discard the measurements that already landed. A `startDate`
 * re-imports that whole window rather than resuming from the newest stored
 * activity, which is how a backfill after a schema change is driven. `to`
 * ends the window (default: now), for importing a month at a time.
 */
export async function syncIntegration(
	integration: Integration,
	from: Date,
	startDate?: string,
	to?: Date,
): Promise<SyncResult> {
	// Nothing to fetch: WHOOP's data comes in as an uploaded export.
	if (integration.vendor === "whoop")
		return { error: "WHOOP is imported from an export, not synced" };
	if (integration.vendor === "withings") {
		const data = await new WithingsClient().syncMeasurements(
			integration,
			from,
			to,
		);
		return data.isErr()
			? { error: String(data.error) }
			: { imported: data.value };
	}

	const client = new GarminClient();
	const data = await client.syncMeasurements(integration, from, to);
	if (data.isErr()) return { error: String(data.error) };
	const activities = await client.syncActivities(integration, {
		from: startDate ? dayjs(startDate).toDate() : undefined,
		to,
	});
	return {
		imported: data.value,
		activities: activities.isErr() ? 0 : activities.value,
		activitiesError: activities.isErr() ? String(activities.error) : undefined,
	};
}

let running = false;
let tail: Promise<unknown> = Promise.resolve();

/**
 * Runs `work` after everything queued before it: the hourly sync and the
 * background imports (lib/jobs.ts) share the garmin service, which is one
 * process and would interleave two members' logins.
 */
export function oneAtATime<T>(work: () => Promise<T>): Promise<T> {
	const result = tail.then(work);
	tail = result.catch(() => {});
	return result;
}

/**
 * Every member's integrations, Withings then Garmin, the last week of each:
 * the hourly run. One at a time (the garmin service is one process); a call
 * while one runs is dropped and returns null. Each member's outcome is
 * logged, never their data.
 */
export async function syncEveryone() {
	if (running) return null;
	running = true;
	try {
		return await oneAtATime(() => syncAll());
	} finally {
		running = false;
	}
}

async function syncAll() {
	{
		const from = dayjs().subtract(1, "week").toDate();
		const results: ({ userId: string; vendor: string } & SyncResult)[] = [];
		for (const vendor of ["withings", "garmin"] as const) {
			const integrations = await db
				.select()
				.from(schema.integrations)
				.where(sql`${schema.integrations.vendor} = ${vendor}`);
			for (const integration of integrations) {
				const result = await syncIntegration(integration, from).catch(
					(e: unknown) => ({ error: String(e) }) as SyncResult,
				);
				results.push({ userId: integration.userId, vendor, ...result });
				console.log(
					`sync: ${vendor} for ${integration.userId}: ${
						result.error ? `failed: ${result.error}` : "ok"
					}`,
				);
			}
		}
		return results;
	}
}
