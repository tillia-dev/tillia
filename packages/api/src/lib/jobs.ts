import dayjs from "dayjs";
import { and, asc, eq } from "drizzle-orm";
import { db } from "../db";
import * as schema from "../db/schema";
import { oneAtATime, syncIntegration } from "./sync";

let working = false;

/**
 * Queues the history import of a just-connected integration from
 * `startDate` (YYYY-MM-DD) and starts the worker: connecting answers at
 * once, and the import runs behind it.
 */
export async function enqueueImport(
	integration: { id: string; userId: string },
	startDate: string,
) {
	const [job] = await db
		.insert(schema.jobs)
		.values({
			kind: "import",
			startDate,
			userId: integration.userId,
			integrationId: integration.id,
		})
		.returning();
	void runJobs();
	return job;
}

/**
 * Runs queued jobs, oldest first, until none is left. One worker at a time,
 * and each job waits its turn with the hourly sync (`oneAtATime`). A job
 * whose integration was disconnected meanwhile fails rather than running.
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
			const error = await oneAtATime(async () => {
				const [integration] = await db
					.select()
					.from(schema.integrations)
					.where(
						and(
							eq(schema.integrations.id, job.integrationId),
							eq(schema.integrations.userId, job.userId),
						),
					);
				if (!integration) return "The integration was disconnected";
				const result = await syncIntegration(
					integration,
					dayjs(job.startDate).toDate(),
					job.startDate,
				);
				return result.error ?? result.activitiesError ?? null;
			}).catch((e: unknown) => String(e));
			await db
				.update(schema.jobs)
				.set({
					status: error ? "failed" : "done",
					error,
					finishedAt: new Date(),
				})
				.where(eq(schema.jobs.id, job.id));
			console.log(
				`jobs: import for ${job.userId}: ${error ? `failed: ${error}` : "done"}`,
			);
		}
	} finally {
		working = false;
	}
}

/**
 * At boot: a job that was running when the server stopped runs again, and
 * the queue starts.
 */
export async function resumeJobs() {
	await db
		.update(schema.jobs)
		.set({ status: "queued" })
		.where(eq(schema.jobs.status, "running"));
	void runJobs();
}
