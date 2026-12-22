/** A member's sessions for the fitness model, from the database; the model is in ./fitness. */
import { eq, sql } from "drizzle-orm";
import { db } from "../db";
import * as schema from "../db/schema";
import { fitnessModel } from "./fitness";

/** How many of the model's days are returned. */
const SHOWN_DAYS = 365;

/**
 * One member's fitness model as of `today` (their own local date). The model
 * runs over their whole history, so the first day shown already carries what
 * came before it; only the last 365 days are returned. A model, not medical
 * or training advice.
 */
export async function loadFitness(userId: string, today: string) {
	const t = schema.activities;
	const rows = await db
		.select({
			start: t.startTimeLocal,
			load: sql<
				number | null
			>`json_extract(${t.metrics}, '$.activityTrainingLoad')`,
		})
		.from(t)
		.where(eq(t.userId, userId));
	const model = fitnessModel(
		rows.map((r) => ({
			date: r.start.toISOString().slice(0, 10),
			load: r.load,
		})),
		today,
	);
	return { ...model, days: model.days.slice(-SHOWN_DAYS) };
}
