/** A member's data for the flags, from the database; the rules are in ./flags. */
import { and, eq, gte, lte } from "drizzle-orm";
import { db } from "../db";
import * as schema from "../db/schema";
import { type Translator, translator } from "../i18n";
import { addDays, analyse } from "./cycle";
import { cycleFeatures, listDays } from "./cycle-store";
import { loadFeatures } from "./features-store";
import { detectFlags, type Flag, type LoadDay } from "./flags";
import { kindOf } from "./garmin/constants";
import type { ActivityKind } from "./garmin/types";

/** Nights the flags look at: a run and the 5 HRV nights fit well inside. */
const NIGHTS = 14;
const LOAD_DAYS = 28;
/** The sports whose minutes can stand in for a missing training load. */
const MINUTES_STAND_IN = new Set<ActivityKind>([
	"running",
	"trail_running",
	"strength_training",
]);

/**
 * One member's training load per day over the last 28 days: Garmin's own
 * activity training load (EPOC-based, so it counts intensity as well as
 * time). A run or strength session without one (a manual entry) counts its
 * duration in minutes; any other sport without one counts nothing, or five
 * hours of golf or an easy hike would read as a very hard week. The day is
 * the activity's local start (stored as local wall time).
 */
export async function loadTraining(
	userId: string,
	today: string,
): Promise<LoadDay[]> {
	const t = schema.activities;
	const rows = await db
		.select({
			start: t.startTimeLocal,
			durationS: t.durationS,
			typeKey: t.typeKey,
			metrics: t.metrics,
		})
		.from(t)
		.where(
			and(
				eq(t.userId, userId),
				gte(
					t.startTimeLocal,
					new Date(`${addDays(today, 1 - LOAD_DAYS)}T00:00:00Z`),
				),
				lte(t.startTimeLocal, new Date(`${today}T23:59:59Z`)),
			),
		);
	return rows.map((r) => ({
		date: r.start.toISOString().slice(0, 10),
		load:
			r.metrics?.activityTrainingLoad ??
			(MINUTES_STAND_IN.has(kindOf(r.typeKey)) ? (r.durationS ?? 0) / 60 : 0),
	}));
}

/** The flags active for one member as of `today` (their own local date). */
export async function loadFlags(
	userId: string,
	today: string,
	t: Translator = translator(),
): Promise<Flag[]> {
	const days = await listDays(userId);
	const [features, loads, cycleFeats] = await Promise.all([
		loadFeatures(userId, addDays(today, 1 - NIGHTS), today),
		loadTraining(userId, today),
		cycleFeatures(userId, days, today),
	]);
	return detectFlags({
		features,
		cycle: days.length ? analyse(days, today, cycleFeats) : null,
		loads,
		today,
		t,
	});
}
