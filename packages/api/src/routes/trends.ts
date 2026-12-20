import dayjs from "dayjs";
import {
	and,
	count,
	eq,
	gte,
	inArray,
	lte,
	max,
	min,
	type SQL,
	sql,
} from "drizzle-orm";
import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { db } from "../db/index.ts";
import * as schema from "../db/schema.ts";
import { KIND_BY_TYPE_KEY } from "../lib/garmin/constants.ts";
import type { ActivityMetrics } from "../lib/garmin/types.ts";

export const garminEntityMap = {
	sleep_score: {
		key: "sleep_score",
		unit: "score",
	},
	sleep_total_hours: {
		key: "sleep_total_hours",
		unit: "hours",
	},
	sleep_deep_hours: {
		key: "sleep_deep_hours",
		unit: "hours",
	},
	sleep_light_hours: {
		key: "sleep_light_hours",
		unit: "hours",
	},
	sleep_rem_hours: {
		key: "sleep_rem_hours",
		unit: "hours",
	},
	sleep_awake_hours: {
		key: "sleep_awake_hours",
		unit: "hours",
	},
	resting_heart_rate: {
		key: "resting_heart_rate",
		unit: "bpm",
	},
	heart_rate_max: {
		key: "heart_rate_max",
		unit: "bpm",
	},
	heart_rate_min: {
		key: "heart_rate_min",
		unit: "bpm",
	},
	heart_rate_avg: {
		key: "heart_rate_avg",
		unit: "bpm",
	},
	heart_rate: {
		key: "heart_rate",
		unit: "bpm",
	},
	hrv_weekly_avg: {
		key: "hrv_weekly_avg",
		unit: "ms",
	},
	hrv_last_night_avg: {
		key: "hrv_last_night_avg",
		unit: "ms",
	},
	hrv_status: {
		key: "hrv_status",
		unit: "status",
	},
	hrv_low_upper: {
		key: "hrv_low_upper",
		unit: "ms",
	},
	hrv_balanced_low: {
		key: "hrv_balanced_low",
		unit: "ms",
	},
	hrv_balanced_upper: {
		key: "hrv_balanced_upper",
		unit: "ms",
	},
} as const;

export const granularEntities = ["heart_rate"] as const;

// `entity` is any string from the URL, while the column's type only admits the
// types tillia stores, so the comparison is written out: an unknown entity
// simply matches no rows.
const observationTypeIs = (entity: string) =>
	sql`${schema.observations.type} = ${entity}`;

/**
 * Rows by calendar day, the first row of each day kept. Looking a day up here
 * instead of formatting every row for every day of the range: a year of
 * weights was 366 × 200 dayjs formats, ~170 ms of blocking per request.
 */
const byDay = <T extends { date: Date }>(rows: T[]) => {
	const days = new Map<string, T>();
	for (const row of rows) {
		const day = dayjs(row.date).format("YYYY-MM-DD");
		if (!days.has(day)) days.set(day, row);
	}
	return days;
};

// Read by key: each figure is a number on running and trail metrics.
type RunMetrics = Partial<Record<string, number | null>>;
const perKm = (mps: number | null | undefined) => (mps ? 1000 / mps : null);

/**
 * Figures inferred from each run's stored metrics (road and trail): one
 * point per day with a run, that day's runs averaged. Pace is seconds per km.
 */
export const runEntities = {
	run_cadence: {
		label: "Run Cadence",
		unit: "spm",
		of: (m: RunMetrics) => m.averageCadence,
	},
	run_stride_length: {
		label: "Stride Length",
		unit: "cm",
		of: (m: RunMetrics) => m.avgStrideLengthCm,
	},
	run_vertical_oscillation: {
		label: "Vertical Oscillation",
		unit: "cm",
		of: (m: RunMetrics) => m.avgVerticalOscillationCm,
	},
	run_vertical_ratio: {
		label: "Vertical Ratio",
		unit: "%",
		of: (m: RunMetrics) => m.avgVerticalRatio,
	},
	run_ground_contact_time: {
		label: "Ground Contact Time",
		unit: "ms",
		of: (m: RunMetrics) => m.avgGroundContactTimeMs,
	},
	run_power: {
		label: "Run Power",
		unit: "W",
		of: (m: RunMetrics) => m.avgPowerW,
	},
	run_pace: {
		label: "Run Pace",
		unit: "/km",
		of: (m: RunMetrics) => perKm(m.averageSpeedMps),
	},
	run_grade_adjusted_pace: {
		label: "Grade Adjusted Pace",
		unit: "/km",
		of: (m: RunMetrics) => perKm(m.avgGradeAdjustedSpeedMps),
	},
	run_heart_rate: {
		label: "Run Heart Rate",
		unit: "bpm",
		of: (m: RunMetrics) => m.averageHr,
	},
	vo2_max: {
		label: "VO2 Max",
		unit: "ml/kg/min",
		of: (m: RunMetrics) => m.vo2Max,
	},
} as const;
type RunEntity = keyof typeof runEntities;

const runTypeKeys = Object.entries(KIND_BY_TYPE_KEY)
	.filter(([, kind]) => kind === "running" || kind === "trail_running")
	.map(([key]) => key);

/** Each run of the caller's in the range: its local start and metrics. */
const runsOf = async (userId: string, startDate?: string, endDate?: string) => {
	const a = schema.activities;
	const conditions: SQL[] = [
		eq(a.userId, userId),
		inArray(a.typeKey, runTypeKeys),
	];
	if (startDate) conditions.push(gte(a.startTimeLocal, new Date(startDate)));
	if (endDate)
		conditions.push(
			lte(a.startTimeLocal, new Date(`${endDate}T23:59:59.999Z`)),
		);
	const rows = await db
		.select({ date: a.startTimeLocal, metrics: a.metrics })
		.from(a)
		.where(and(...conditions));
	return rows.map((r) => ({
		date: r.date,
		metrics: (r.metrics ?? {}) as ActivityMetrics as unknown as RunMetrics,
	}));
};

/** One run figure's daily points, oldest first, run days only. */
const runSeries = (
	runs: Awaited<ReturnType<typeof runsOf>>,
	entity: RunEntity,
) => {
	const days = new Map<string, number[]>();
	for (const r of runs) {
		const v = runEntities[entity].of(r.metrics);
		if (v == null) continue;
		const day = dayjs(r.date).format("YYYY-MM-DD");
		days.set(day, [...(days.get(day) ?? []), v]);
	}
	return [...days.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([date, vs]) => ({
			date,
			value: vs.reduce((x, y) => x + y, 0) / vs.length,
		}));
};

/**
 * Every observation type the caller has, raw: All data lists one card per
 * row. The label loses its trailing unit ("Weight (kg)" is "Weight").
 */
const listTypes = async (userId: string) => {
	const o = schema.observations;
	const rows = await db
		.select({
			type: o.type,
			source: o.source,
			label: max(o.label),
			unit: max(o.unit),
			count: count(),
			first: min(o.observedAt),
			last: max(o.observedAt),
		})
		.from(o)
		.where(eq(o.userId, userId))
		.groupBy(o.type, o.source)
		.orderBy(o.source, o.type);
	const runs = await runsOf(userId);
	const inferred = (Object.keys(runEntities) as RunEntity[]).flatMap((type) => {
		const points = runSeries(runs, type);
		if (points.length === 0) return [];
		return [
			{
				type,
				source: "garmin" as const,
				label: runEntities[type].label,
				unit: runEntities[type].unit,
				count: points.length,
				first: new Date(points[0]?.date as string),
				last: new Date(points.at(-1)?.date as string),
				inferred: true,
			},
		];
	});
	return [
		...rows.map((r) => ({
			...r,
			label: (r.label ?? r.type).replace(/\s*\([^)]*\)$/, ""),
			inferred: false,
		})),
		...inferred,
	];
};

const app = new Hono()
	.get(
		"/",
		describeRoute({ tags: ["Trends"], summary: "List metric types" }),
		async (c) => c.json(await listTypes(c.var.user.id)),
	)
	.get(
		"/:entity",
		describeRoute({ tags: ["Trends"], summary: "A metric over time" }),
		async (c) => {
			const entity = c.req.param("entity") as string;
			if (entity in runEntities) {
				const runs = await runsOf(
					c.var.user.id,
					c.req.query("startDate"),
					c.req.query("endDate"),
				);
				const { label, unit } = runEntities[entity as RunEntity];
				return c.json(
					runSeries(runs, entity as RunEntity).map((p) => ({
						...p,
						label,
						unit,
					})),
				);
			}
			// Every query below is the caller's own: tillia has more than one member.
			const userId = c.var.user.id;
			const mine = eq(schema.observations.userId, userId);
			const startDate = c.req.query("startDate");
			const endDate = c.req.query("endDate");

			const buildDateFilter = () => {
				// The same 30 days the responses default to below: without it, intraday
				// heart rate came back for every hour ever recorded.
				const conditions = [
					mine,
					gte(
						schema.observations.observedAt,
						startDate
							? new Date(startDate)
							: dayjs().subtract(30, "day").startOf("day").toDate(),
					),
				];
				if (endDate) {
					conditions.push(
						lte(
							schema.observations.observedAt,
							new Date(`${endDate}T23:59:59.999Z`),
						),
					);
				}
				return and(...conditions);
			};

			if (entity in garminEntityMap) {
				const dateFilter = buildDateFilter();
				const conditions: SQL[] = [observationTypeIs(entity), mine];
				if (dateFilter) conditions.push(dateFilter);

				const data = await db
					.select({
						date: schema.observations.observedAt,
						value: schema.observations.value,
					})
					.from(schema.observations)
					.where(and(...conditions));

				const isGranular = (granularEntities as readonly string[]).includes(
					entity,
				);

				if (isGranular) {
					const start = startDate
						? dayjs(startDate)
						: dayjs().subtract(30, "day");
					const end = endDate ? dayjs(endDate) : dayjs();
					const diffHours = end.diff(start, "hour");
					const diffDays = end.diff(start, "day");

					let aggregatedData: { date: string; value: number }[] = [];

					if (diffHours <= 24) {
						aggregatedData = data.map((d) => ({
							date: dayjs(d.date).toISOString(),
							value: d.value,
						}));
					} else if (diffDays <= 7) {
						const buckets = new Map<string, number[]>();
						for (const d of data) {
							const time = dayjs(d.date);
							const bucketKey = time
								.format("YYYY-MM-DD HH:")
								.concat(
									String(Math.floor(time.minute() / 15) * 15).padStart(2, "0"),
								);
							const bucket = buckets.get(bucketKey) ?? [];
							bucket.push(d.value);
							buckets.set(bucketKey, bucket);
						}
						aggregatedData = Array.from(buckets.entries())
							.map(([bucketKey, values]) => ({
								date: dayjs(bucketKey, "YYYY-MM-DD HH:mm").toISOString(),
								value: values.reduce((a, b) => a + b, 0) / values.length,
							}))
							.sort(
								(a, b) =>
									new Date(a.date).getTime() - new Date(b.date).getTime(),
							);
					} else {
						const buckets = new Map<string, number[]>();
						for (const d of data) {
							const bucketKey = dayjs(d.date).format("YYYY-MM-DD HH:00");
							const bucket = buckets.get(bucketKey) ?? [];
							bucket.push(d.value);
							buckets.set(bucketKey, bucket);
						}
						aggregatedData = Array.from(buckets.entries())
							.map(([bucketKey, values]) => ({
								date: dayjs(bucketKey, "YYYY-MM-DD HH:mm").toISOString(),
								value: values.reduce((a, b) => a + b, 0) / values.length,
							}))
							.sort(
								(a, b) =>
									new Date(a.date).getTime() - new Date(b.date).getTime(),
							);
					}

					return c.json(
						aggregatedData.map((d) => ({
							date: d.date,
							label: entity,
							unit: garminEntityMap[entity as keyof typeof garminEntityMap]
								.unit,
							value: Math.round(d.value * 10) / 10,
						})),
					);
				}

				const allDates: string[] = [];
				const start = startDate
					? dayjs(startDate)
					: dayjs().subtract(30, "day");
				const end = endDate ? dayjs(endDate) : dayjs();
				let current = start;
				while (current.isBefore(end) || current.isSame(end, "day")) {
					allDates.push(current.format("YYYY-MM-DD"));
					current = current.add(1, "day");
				}

				const dataByDay = byDay(data);
				const result = allDates.map((dateStr) => {
					const dayData = dataByDay.get(dateStr);
					return {
						date: dateStr,
						label: entity,
						unit: garminEntityMap[entity as keyof typeof garminEntityMap].unit,
						value: dayData?.value ?? null,
					};
				});

				return c.json(result);
			}

			// Every other observation type: Withings (weight, fat_ratio_pct, ...) and
			// Garmin's daily totals (steps, calories, ...).
			const obsConditions: SQL[] = [observationTypeIs(entity), mine];
			if (startDate) {
				obsConditions.push(
					gte(schema.observations.observedAt, new Date(startDate)),
				);
			}
			if (endDate) {
				obsConditions.push(
					lte(
						schema.observations.observedAt,
						new Date(`${endDate}T23:59:59.999Z`),
					),
				);
			}

			const data = await db
				.select({
					date: schema.observations.observedAt,
					value: schema.observations.value,
					unit: schema.observations.unit,
				})
				.from(schema.observations)
				.where(and(...obsConditions));

			// Generate all dates in range
			const allDates: string[] = [];
			const start = startDate ? dayjs(startDate) : dayjs().subtract(30, "day");
			const end = endDate ? dayjs(endDate) : dayjs();
			let current = start;
			while (current.isBefore(end) || current.isSame(end, "day")) {
				allDates.push(current.format("YYYY-MM-DD"));
				current = current.add(1, "day");
			}

			// Map data to dates
			const dataByDay = byDay(data);
			const result = allDates.map((dateStr) => {
				const dayData = dataByDay.get(dateStr);
				return {
					date: dateStr,
					label: entity,
					// The unit the sync stored ("kg" for weight, "steps" for steps).
					unit: data[0]?.unit ?? "%",
					value: dayData?.value ?? null,
				};
			});

			return c.json(result);
		},
	);

export default app;
