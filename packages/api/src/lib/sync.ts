import dayjs from "dayjs";
import { and, DrizzleQueryError, eq, sql } from "drizzle-orm";
import { db } from "../db";
import * as schema from "../db/schema";
import { GarminClient } from "./garmin/sdk";
import { garminAvailable } from "./garmin/service";
import { purgeLeftovers } from "./remove-integration";
import { recordSync, type SyncFailure } from "./sync-status";
import { WithingsClient } from "./withings/sdk";

type Integration = typeof schema.integrations.$inferSelect;

export type SyncResult = {
	imported?: number | undefined;
	activities?: number | undefined;
	failure?: SyncFailure | undefined;
};

export const WHOOP_NOT_SYNCED = "WHOOP is imported from an export, not synced";

/** A thrown error: a bug or the database, not the vendor. */
export function unexpected(error: unknown): SyncFailure {
	// A failed query's message carries its parameters, which are the member's
	// readings and tokens: log its cause only.
	const cause = error instanceof DrizzleQueryError ? error.cause : error;
	return { code: "unexpected", detail: String(cause) };
}

/** Whether this server still has what the vendor's sync needs. */
function setUp(vendor: "withings" | "garmin") {
	return vendor === "garmin"
		? garminAvailable()
		: Boolean(Bun.env.WITHINGS_CLIENT_ID && Bun.env.WITHINGS_CLIENT_SECRET);
}

const DISCONNECTED: SyncFailure = {
	code: "unexpected",
	detail: "The integration was disconnected",
};

/** The integration as it is now, or undefined once removed. */
async function currentRow({ id, userId }: Integration) {
	const [row] = await db
		.select()
		.from(schema.integrations)
		.where(
			and(
				eq(schema.integrations.id, id),
				eq(schema.integrations.userId, userId),
			),
		);
	return row;
}

/**
 * One integration's sync since `from`. Garmin's activities are keyed and
 * range-resolved independently of the observation import, so a failure there
 * doesn't discard the measurements that already landed. A `startDate`
 * re-imports that whole window rather than resuming from the newest stored
 * activity, which is how a backfill after a schema change is driven. `to`
 * ends the window (default: now), for importing a month at a time.
 *
 * Callers may hold a row read a while ago, so it is read again here, and an
 * integration removed while syncing gets what was just written taken away.
 */
export async function syncIntegration(
	integration: Integration,
	from: Date,
	startDate?: string,
	to?: Date,
): Promise<SyncResult> {
	// Nothing to fetch: WHOOP's data comes in as an uploaded export.
	if (integration.vendor === "whoop")
		return { failure: { code: "unexpected", detail: WHOOP_NOT_SYNCED } };
	const vendor = integration.vendor === "withings" ? "withings" : "garmin";
	if (!setUp(vendor))
		return {
			failure: { code: "not_set_up", detail: `${vendor} is not set up` },
		};
	const row = await currentRow(integration);
	if (!row) return { failure: DISCONNECTED };

	const outcome = await syncVendor(row, from, startDate, to).then(
		(result) => ({ result }),
		(error: unknown) => ({ error }),
	);
	if (!(await currentRow(row))) {
		await purgeLeftovers(row);
		return { failure: DISCONNECTED };
	}
	if ("error" in outcome) throw outcome.error;
	return outcome.result;
}

async function syncVendor(
	integration: Integration,
	from: Date,
	startDate?: string,
	to?: Date,
): Promise<SyncResult> {
	if (integration.vendor === "withings") {
		const data = await new WithingsClient().syncMeasurements(
			integration,
			from,
			to,
		);
		return data.isErr() ? { failure: data.error } : { imported: data.value };
	}

	const client = new GarminClient();
	const data = await client.syncMeasurements(integration, from, to);
	if (data.isErr()) return { failure: data.error };
	const { imported, missed } = data.value;
	const activities = await client.syncActivities(integration, {
		from: startDate ? dayjs(startDate).toDate() : undefined,
		to,
	});
	return {
		imported,
		activities: activities.isErr() ? 0 : activities.value,
		failure: activities.isErr()
			? activities.error
			: missed > 0
				? { code: "incomplete", detail: `${missed} requests failed` }
				: undefined,
	};
}

/**
 * A sync of the last days, as the hourly run and a member's Sync do it: the
 * outcome is recorded on the integration (lib/sync-status.ts). Never throws.
 * History imports call syncIntegration: they are about old months, not how
 * syncing is going now.
 */
export async function syncAndRecord(
	integration: Integration,
	from: Date,
	startDate?: string,
): Promise<SyncResult> {
	const result = await syncIntegration(integration, from, startDate).catch(
		(e: unknown): SyncResult => ({ failure: unexpected(e) }),
	);
	const { vendor, userId } = integration;
	if (result.failure)
		console.log(
			`sync: ${vendor} for ${userId}: ${result.failure.code} (${result.failure.detail})`,
		);
	try {
		await recordSync(integration, result.failure);
	} catch (e) {
		console.error(
			`sync: ${vendor} for ${userId} not recorded: ${unexpected(e).detail}`,
		);
	}
	return result;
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
				const result = await syncAndRecord(integration, from);
				results.push({ userId: integration.userId, vendor, ...result });
				console.log(
					`sync: ${vendor} for ${integration.userId}: ${
						result.failure ? `failed: ${result.failure.code}` : "ok"
					}`,
				);
			}
		}
		return results;
	}
}
