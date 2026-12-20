/** A member's logged cycle days in the database; the analysis is in ./cycle. */
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db } from "../db";
import * as schema from "../db/schema";
import type { CycleDay, CycleDayInput } from "./cycle";
import type { DayFeatures } from "./features";
import { loadFeatures } from "./features-store";

const columns = {
	date: schema.cycleDays.date,
	temperatureC: schema.cycleDays.temperatureC,
	flow: schema.cycleDays.flow,
	mucus: schema.cycleDays.mucus,
	lhTest: schema.cycleDays.lhTest,
	notes: schema.cycleDays.notes,
};

/** A member's logged days, oldest first, optionally within a range. */
export function listDays(
	userId: string,
	range: { startDate?: string; endDate?: string } = {},
): Promise<CycleDay[]> {
	const t = schema.cycleDays;
	return db
		.select(columns)
		.from(t)
		.where(
			and(
				eq(t.userId, userId),
				range.startDate ? gte(t.date, range.startDate) : undefined,
				range.endDate ? lte(t.date, range.endDate) : undefined,
			),
		)
		.orderBy(asc(t.date));
}

/**
 * Sets the given fields on a day, keeping the others: the temperature in the
 * morning and the flow later don't overwrite each other. A day left with
 * nothing in it is removed.
 */
export async function logDay(
	userId: string,
	date: string,
	input: CycleDayInput,
): Promise<CycleDay | null> {
	const t = schema.cycleDays;
	const set = { ...input, updatedAt: new Date() };
	const [row] = await db
		.insert(t)
		.values({ userId, date, ...set })
		.onConflictDoUpdate({ target: [t.userId, t.date], set })
		.returning(columns);
	if (
		row &&
		Object.entries(row).every(([k, v]) => k === "date" || v === null)
	) {
		await deleteDay(userId, date);
		return null;
	}
	return row ?? null;
}

export async function deleteDay(userId: string, date: string) {
	const t = schema.cycleDays;
	const deleted = await db
		.delete(t)
		.where(and(eq(t.userId, userId), eq(t.date, date)))
		.returning({ date: t.date });
	return deleted.length > 0;
}

/**
 * The member's overnight features over the span of their logged days (to
 * `today` at least), for the wearable signals in the cycle analysis.
 */
export async function cycleFeatures(
	userId: string,
	days: CycleDay[],
	today: string,
): Promise<DayFeatures[]> {
	const first = days[0];
	if (!first) return [];
	const last = days[days.length - 1]?.date ?? today;
	return loadFeatures(userId, first.date, last > today ? last : today);
}
