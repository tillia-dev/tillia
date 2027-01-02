import dayjs from "dayjs";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "../db";
import * as schema from "../db/schema";
import { tell, translator } from "../i18n";
import {
	oneAtATime,
	type SyncResult,
	syncIntegration,
	unexpected,
} from "./sync";
import { storedSyncError } from "./sync-status";

let working = false;

/** Months in a row that bring nothing before a history import stops. */
export const EMPTY_MONTHS_TO_STOP = 12;

/**
 * Queues the history import of an integration and starts the worker:
 * connecting answers at once, and the import runs behind it. It starts at
 * the current month and walks back, one month at a time, until 12 months in
 * a row bring nothing; `startDate` (YYYY-MM-DD) is a floor it never goes
 * past (its month is the last one imported, from that day on).
 */
export async function enqueueImport(
	integration: { id: string; userId: string },
	startDate?: string | null,
) {
	const [job] = await db
		.insert(schema.jobs)
		.values({
			kind: "import",
			startDate: startDate ?? null,
			userId: integration.userId,
			integrationId: integration.id,
		})
		.returning();
	void runJobs();
	return job;
}

type Job = typeof schema.jobs.$inferSelect;

/**
 * After a reconnect: imports what is missing. From the newest reading when
 * the last import finished; the whole walk again (with its floor) when it
 * failed or there was none. A `startDate` given wins, and an import already
 * queued or running is left to it.
 */
export async function enqueueCatchUp(
	integration: Pick<
		typeof schema.integrations.$inferSelect,
		"id" | "userId" | "vendor"
	>,
	startDate?: string,
) {
	const [latest] = await db
		.select()
		.from(schema.jobs)
		.where(
			and(
				eq(schema.jobs.userId, integration.userId),
				eq(schema.jobs.integrationId, integration.id),
				eq(schema.jobs.kind, "import"),
			),
		)
		.orderBy(desc(schema.jobs.createdAt), desc(sql`rowid`))
		.limit(1);
	if (latest?.status === "queued" || latest?.status === "running") return;

	let floor = latest?.startDate ?? null;
	if (latest?.status === "done") {
		const [newest] = await db
			.select({ observedAt: schema.observations.observedAt })
			.from(schema.observations)
			.where(
				and(
					eq(schema.observations.userId, integration.userId),
					eq(schema.observations.source, integration.vendor),
				),
			)
			.orderBy(desc(schema.observations.observedAt))
			.limit(1);
		floor = newest ? dayjs(newest.observedAt).format("YYYY-MM-DD") : null;
	}
	await enqueueImport(integration, startDate ?? floor);
}

/**
 * One month of a job's walk back, under the lock the hourly sync takes: the
 * garmin service is one process, but a long backfill mustn't hold it for
 * the whole walk, so the lock is per month. Returns what was stored, or why
 * it failed.
 */
type MonthResult = { error: string } | { stored: number };

function importMonth(job: Job, month: dayjs.Dayjs) {
	return oneAtATime(async (): Promise<MonthResult> => {
		const [integration] = await db
			.select()
			.from(schema.integrations)
			.where(
				and(
					eq(schema.integrations.id, job.integrationId),
					eq(schema.integrations.userId, job.userId),
				),
			);
		if (!integration) return { error: "The integration was disconnected" };
		const start = month.startOf("month");
		// The floor's own month starts on the floor's day.
		const from =
			job.startDate && dayjs(job.startDate).isAfter(start)
				? dayjs(job.startDate)
				: start;
		const now = dayjs();
		const end = month.endOf("month");
		const to = end.isAfter(now) ? now : end;
		const result = await syncIntegration(
			integration,
			from.toDate(),
			from.format("YYYY-MM-DD"),
			to.toDate(),
		).catch((e: unknown): SyncResult => ({ failure: unexpected(e) }));
		const { failure } = result;
		// A day or two that failed doesn't stop the walk, or one bad day would
		// make an import impossible to finish.
		if (failure && failure.code !== "incomplete") {
			console.log(`jobs: ${failure.code} (${failure.detail})`);
			return {
				error: String(storedSyncError(integration.vendor, failure.code)),
			};
		}
		return { stored: (result.imported ?? 0) + (result.activities ?? 0) };
	}).catch((e: unknown): MonthResult => ({ error: String(e) }));
}

/**
 * Walks a job back from its cursor (this month, for a new one), saving the
 * cursor, the run of empty months and the total after every month, so a
 * restart carries on where it was. Returns the error that stopped it, or
 * null when it finished.
 */
async function walkBack(job: Job): Promise<string | null> {
	let cursor = job.cursor ?? dayjs().format("YYYY-MM");
	let empty = job.emptyMonths;
	let imported = job.imported;
	const floor = job.startDate?.slice(0, 7);

	while (empty < EMPTY_MONTHS_TO_STOP && (!floor || cursor >= floor)) {
		const month = dayjs(`${cursor}-01`);
		const result = await importMonth(job, month);
		if ("error" in result) return result.error;
		empty = result.stored ? 0 : empty + 1;
		imported += result.stored;
		cursor = month.subtract(1, "month").format("YYYY-MM");
		await db
			.update(schema.jobs)
			.set({ cursor, emptyMonths: empty, imported })
			.where(eq(schema.jobs.id, job.id));
	}
	return null;
}

/**
 * Runs queued jobs, oldest first, until none is left. One worker at a time;
 * each job takes its turn with the hourly sync month by month (`walkBack`).
 * A job whose integration was disconnected meanwhile fails rather than
 * running.
 */
export async function runJobs() {
	if (working) return;
	working = true;
	try {
		for (;;) {
			const [job] = await db
				.select()
				.from(schema.jobs)
				.where(eq(schema.jobs.status, "queued"))
				.orderBy(asc(schema.jobs.createdAt))
				.limit(1);
			if (!job) return;
			await db
				.update(schema.jobs)
				.set({ status: "running" })
				.where(eq(schema.jobs.id, job.id));
			const error = await walkBack(job).catch((e: unknown) => String(e));
			await db
				.update(schema.jobs)
				.set({
					status: error ? "failed" : "done",
					error,
					finishedAt: new Date(),
				})
				.where(eq(schema.jobs.id, job.id));
			console.log(
				`jobs: import for ${job.userId}: ${error ? `failed: ${tell(translator(), error)}` : "done"}`,
			);
		}
	} finally {
		working = false;
	}
}

/**
 * At boot: a job that was running when the server stopped is queued again
 * and resumes from its cursor, and the queue starts.
 */
export async function resumeJobs() {
	await db
		.update(schema.jobs)
		.set({ status: "queued" })
		.where(eq(schema.jobs.status, "running"));
	void runJobs();
}
