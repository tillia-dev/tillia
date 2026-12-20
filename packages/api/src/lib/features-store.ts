/** A member's observations for the features, from the database; the maths is in ./features. */
import dayjs from "dayjs";
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "../db";
import * as schema from "../db/schema";
import {
	BASELINE_DAYS,
	type DayFeatures,
	dailyFeatures,
	featureTypes,
} from "./features";

/** One member's features for `from`..`to` (YYYY-MM-DD), baselines included. */
export async function loadFeatures(
	userId: string,
	from: string,
	to: string,
): Promise<DayFeatures[]> {
	const t = schema.observations;
	const rows = await db
		.select({ type: t.type, value: t.value, observedAt: t.observedAt })
		.from(t)
		.where(
			and(
				eq(t.userId, userId),
				inArray(t.type, [...featureTypes]),
				gte(
					t.observedAt,
					dayjs(from).subtract(BASELINE_DAYS, "day").startOf("day").toDate(),
				),
				lte(t.observedAt, dayjs(to).endOf("day").toDate()),
			),
		);
	return dailyFeatures(rows, from, to);
}
