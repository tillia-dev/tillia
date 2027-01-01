import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import {
	and,
	asc,
	desc,
	eq,
	gte,
	inArray,
	lte,
	notInArray,
	sql,
} from "drizzle-orm";
import { Hono } from "hono";
import { describeRoute, validator } from "hono-openapi";
import { z } from "zod";
import { db } from "../db";
import * as schema from "../db/schema";
import { translatorOf } from "../i18n";
import { addDays } from "../lib/cycle";
import { loadFitness } from "../lib/fitness-store";
import { KIND_BY_TYPE_KEY, kindOf } from "../lib/garmin/constants";
import { GarminClient } from "../lib/garmin/sdk";
import type { ActivityKind } from "../lib/garmin/types";

dayjs.extend(utc);

const app = new Hono();

type Bucket = "day" | "week" | "month";

/** The overview's periods: how many buckets of what size, ending today. */
const SUMMARY_RANGES = {
	"7d": { bucket: "day", count: 7 },
	"4w": { bucket: "week", count: 4 },
	"3m": { bucket: "week", count: 13 },
	"6m": { bucket: "month", count: 6 },
	"1y": { bucket: "month", count: 12 },
} satisfies Record<string, { bucket: Bucket; count: number }>;
const RANGE_KEYS = [
	"7d",
	"4w",
	"3m",
	"6m",
	"1y",
] as const satisfies (keyof typeof SUMMARY_RANGES)[];

/**
 * The condition for `kinds`, a comma-separated list of sports (`kind`, one
 * sport, is the same list of one); none, so every activity, without it.
 * "other" is every type key without a kind of its own, so asking for it
 * excludes the known sports not asked for. Filtering on type keys rather than
 * metrics.kind keeps queries on the (userId, typeKey, startTimeGmt) index.
 */
function kindFilter(kinds: string | undefined) {
	if (!kinds) return undefined;
	const wanted = new Set(kinds.split(","));
	const known = Object.entries(KIND_BY_TYPE_KEY);
	const keys = (asked: boolean) =>
		known.filter(([, kind]) => wanted.has(kind) === asked).map(([key]) => key);
	if (!wanted.has("other"))
		return inArray(schema.activities.typeKey, keys(true));
	const excluded = keys(false);
	return excluded.length
		? notInArray(schema.activities.typeKey, excluded)
		: undefined;
}

/**
 * The caller's own date. No later than tomorrow (the furthest a time zone is
 * ahead of UTC): the fitness model walks every day up to it.
 */
const today = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/)
	.refine((d) => !Number.isNaN(Date.parse(d)), "not a date")
	.refine(
		(d) => d <= addDays(new Date().toISOString().slice(0, 10), 1),
		"in the future",
	);

const OUTLINE_POINTS = 40;

/** A route thinned to at most 40 [lat, lon] pairs: enough for a thumbnail. */
function outline(route: { lat: number; lon: number }[]) {
	const step = Math.max(1, Math.ceil(route.length / OUTLINE_POINTS));
	const points = route.filter((_, i) => i % step === 0);
	const last = route.at(-1);
	if (last && points.at(-1) !== last) points.push(last);
	return points.map((p) => [p.lat, p.lon] as const);
}

/** The start of the day, month, or week (Monday) `at` falls in. */
function bucketStart(at: dayjs.Dayjs, bucket: Bucket) {
	if (bucket !== "week") return at.startOf(bucket);
	return at.startOf("day").subtract((at.day() + 6) % 7, "day");
}

export default app
	.get(
		"/",
		describeRoute({ tags: ["Activities"], summary: "List activities" }),
		validator(
			"query",
			z.object({
				startDate: z.string().optional(),
				endDate: z.string().optional(),
				/** Comma-separated sports; `kind` is the older single one. */
				kinds: z.string().optional(),
				kind: z.string().optional(),
				limit: z.string().optional(),
				offset: z.string().optional(),
			}),
		),
		async (c) => {
			const userId = c.var.user.id;
			const query = c.req.valid("query");
			const { startDate, endDate } = query;
			const limit = Number(query.limit ?? 50);
			const offset = Number(query.offset ?? 0);
			const filters = [eq(schema.activities.userId, userId)];
			const sports = kindFilter(query.kinds ?? query.kind);
			if (sports) filters.push(sports);

			if (startDate) {
				filters.push(
					gte(schema.activities.startTimeGmt, dayjs.utc(startDate).toDate()),
				);
			}

			if (endDate) {
				filters.push(
					lte(
						schema.activities.startTimeGmt,
						dayjs.utc(endDate).endOf("day").toDate(),
					),
				);
			}

			const rows = await db
				.select({
					activity: schema.activities,
					route: schema.activityDetails.route,
				})
				.from(schema.activities)
				.leftJoin(
					schema.activityDetails,
					eq(schema.activityDetails.activityId, schema.activities.id),
				)
				.where(and(...filters))
				.orderBy(desc(schema.activities.startTimeGmt))
				.limit(limit)
				.offset(offset);

			const [count] = await db
				.select({ total: sql<number>`count(*)` })
				.from(schema.activities)
				.where(and(...filters));

			// The route's outline for the list's thumbnail, from details already
			// cached by a first view; an activity never opened has none yet.
			const activities = rows.map(({ activity, route }) => ({
				...activity,
				routePreview: route ? outline(route) : null,
			}));

			return c.json({ activities, total: count?.total ?? 0 });
		},
	)
	/**
	 * Monthly totals for the activity-time chart. Aggregated in SQL rather
	 * than by loading every activity, since this spans the full history.
	 */
	.get(
		"/monthly",
		describeRoute({
			tags: ["Activities"],
			summary: "Activity totals by month",
		}),
		async (c) => {
			const userId = c.var.user.id;
			const months = Number(c.req.query("months") ?? 6);
			const from = dayjs
				.utc()
				.subtract(months - 1, "month")
				.startOf("month");

			const rows = await db
				.select({
					month: sql<string>`strftime('%Y-%m', ${schema.activities.startTimeGmt}, 'unixepoch')`,
					typeKey: schema.activities.typeKey,
					totalMinutes: sql<number>`sum(${schema.activities.durationS}) / 60.0`,
					totalKm: sql<number>`sum(${schema.activities.distanceM}) / 1000.0`,
					count: sql<number>`count(*)`,
				})
				.from(schema.activities)
				.where(
					and(
						eq(schema.activities.userId, userId),
						gte(schema.activities.startTimeGmt, from.toDate()),
					),
				)
				.groupBy(
					sql`strftime('%Y-%m', ${schema.activities.startTimeGmt}, 'unixepoch')`,
					schema.activities.typeKey,
				)
				.orderBy(
					asc(
						sql`strftime('%Y-%m', ${schema.activities.startTimeGmt}, 'unixepoch')`,
					),
				);

			// Months with no activity are absent from the GROUP BY, but the chart
			// needs them present as zeroes or the bars misalign against the axis.
			const buckets: Record<
				string,
				{
					month: string;
					running: number;
					trailRunning: number;
					cycling: number;
					swimming: number;
					walking: number;
					strength: number;
					other: number;
					km: number;
				}
			> = {};

			for (let i = 0; i < months; i++) {
				const month = from.add(i, "month").format("YYYY-MM");
				buckets[month] = {
					month,
					running: 0,
					trailRunning: 0,
					cycling: 0,
					swimming: 0,
					walking: 0,
					strength: 0,
					other: 0,
					km: 0,
				};
			}

			for (const row of rows) {
				const bucket = buckets[row.month];
				if (!bucket) continue;

				const minutes = row.totalMinutes ?? 0;
				switch (kindOf(row.typeKey)) {
					case "running":
						bucket.running += minutes;
						break;
					case "trail_running":
						bucket.trailRunning += minutes;
						break;
					case "cycling":
						bucket.cycling += minutes;
						break;
					case "swimming":
						bucket.swimming += minutes;
						break;
					case "walking":
						bucket.walking += minutes;
						break;
					case "strength_training":
						bucket.strength += minutes;
						break;
					case "other":
						bucket.other += minutes;
						break;
				}

				// Every sport's distance, rides and swims included; a strength
				// session's is null and sums to nothing.
				bucket.km += row.totalKm ?? 0;
			}

			return c.json(Object.values(buckets));
		},
	)
	/**
	 * The exercise overview: totals for a period, the same totals for the
	 * period before it (so the page can say "up 3 sessions"), every total per
	 * day, week or month bucket for the chart, and the sports the member has
	 * ever done (what the page offers to filter by).
	 *
	 * A period is whole calendar buckets ending with the current one, so
	 * "4w" is this week and the three before. The previous period is the
	 * same length of time just before it, so a half-done week compares with
	 * the same span rather than a whole one. `kinds` narrows every total to
	 * those sports.
	 */
	.get(
		"/summary",
		describeRoute({
			tags: ["Activities"],
			summary: "Exercise totals for a period, by sport",
		}),
		validator(
			"query",
			z.object({
				range: z.enum(RANGE_KEYS).default("4w"),
				kinds: z.string().optional(),
			}),
		),
		async (c) => {
			const query = c.req.valid("query");
			const range: { bucket: Bucket; count: number } =
				SUMMARY_RANGES[query.range];
			const userId = c.var.user.id;

			const now = dayjs.utc();
			const start = bucketStart(now, range.bucket).subtract(
				range.count - 1,
				range.bucket,
			);
			const previousStart = start.subtract(now.diff(start), "millisecond");

			const metric = (path: string) =>
				sql<number | null>`json_extract(${schema.activities.metrics}, ${path})`;
			const rows = await db
				.select({
					startTimeGmt: schema.activities.startTimeGmt,
					typeKey: schema.activities.typeKey,
					durationS: schema.activities.durationS,
					distanceM: schema.activities.distanceM,
					elevationGainM: metric("$.elevationGainM"),
					sets: metric("$.activeSets"),
					reps: metric("$.totalReps"),
				})
				.from(schema.activities)
				.where(
					and(
						eq(schema.activities.userId, userId),
						kindFilter(query.kinds),
						gte(schema.activities.startTimeGmt, previousStart.toDate()),
					),
				);

			type Sums = ReturnType<typeof zero>;
			const zero = () => ({
				sessions: 0,
				minutes: 0,
				km: 0,
				elevationM: 0,
				sets: 0,
				reps: 0,
			});
			const current = zero();
			const previous = zero();
			// Empty buckets are listed too, so the bars line up with the axis.
			// Each also splits its totals by sport, for the stacked chart.
			const buckets = Array.from({ length: range.count }, (_, i) => ({
				start: start.add(i, range.bucket).format("YYYY-MM-DD"),
				...zero(),
				bySport: {} as Partial<Record<ActivityKind, Sums>>,
			}));

			for (const row of rows) {
				const at = dayjs.utc(row.startTimeGmt);
				const kind = kindOf(row.typeKey);
				const bucket = at.isBefore(start)
					? undefined
					: buckets[bucketStart(at, range.bucket).diff(start, range.bucket)];
				if (bucket) bucket.bySport[kind] ??= zero();
				const into: (Sums | undefined)[] = bucket
					? [current, bucket, bucket.bySport[kind]]
					: at.isBefore(start)
						? [previous]
						: [current];
				for (const sums of into) {
					if (!sums) continue;
					sums.sessions += 1;
					sums.minutes += (row.durationS ?? 0) / 60;
					sums.km += (row.distanceM ?? 0) / 1000;
					sums.elevationM += row.elevationGainM ?? 0;
					sums.sets += row.sets ?? 0;
					sums.reps += row.reps ?? 0;
				}
			}

			// Every sport the member has done, ever: the filter offers these
			// whatever the period, so picking a quiet month doesn't hide one.
			const done = await db
				.selectDistinct({ typeKey: schema.activities.typeKey })
				.from(schema.activities)
				.where(eq(schema.activities.userId, userId));
			const sports = [...new Set(done.map((d) => kindOf(d.typeKey)))];

			return c.json({
				bucket: range.bucket,
				sports,
				current,
				previous,
				buckets,
			});
		},
	)
	.get(
		"/fitness",
		describeRoute({
			tags: ["Activities"],
			summary: "Fitness, fatigue and form from training load",
			description:
				"Daily values over the last 365 days of a model of the caller's training load: fitness (42-day exponential average), fatigue (7-day) and form (the difference). `unscored` counts sessions without a training load, which add nothing; before `settledOn` the fitness line is still ramping up. A model, not medical or training advice.",
		}),
		validator("query", z.object({ today: today.optional() })),
		async (c) => {
			const asOf =
				c.req.valid("query").today ?? new Date().toISOString().slice(0, 10);
			return c.json(await loadFitness(c.var.user.id, asOf));
		},
	)
	.get(
		"/:id",
		describeRoute({ tags: ["Activities"], summary: "Get an activity" }),
		async (c) => {
			const userId = c.var.user.id;

			const [activity] = await db
				.select()
				.from(schema.activities)
				.where(
					and(
						eq(schema.activities.id, c.req.param("id")),
						eq(schema.activities.userId, userId),
					),
				)
				.limit(1);

			if (!activity) {
				return c.json({ error: translatorOf(c)("activities.notFound") }, 404);
			}

			// Details are fetched from Garmin on first view and cached from then
			// on, so this is slow once per activity and instant thereafter. A
			// failure still returns the summary rather than erroring the page.
			// That first fetch also completes the summary metrics, so the
			// activity is returned with whatever it filled in.
			const result = await new GarminClient().fetchActivityDetails(activity);
			if (result.isErr()) {
				console.error(`activity ${activity.id} details:`, result.error);
			}

			return c.json({
				activity: result.isErr()
					? activity
					: { ...activity, metrics: result.value.metrics },
				details: result.isErr() ? null : result.value.details,
				detailsError: result.isErr() ? result.error : undefined,
			});
		},
	);
