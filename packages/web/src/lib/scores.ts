import { differenceInCalendarDays, parseISO } from "date-fns";
import {
	Activity,
	Dumbbell,
	Heart,
	type LucideIcon,
	Moon,
	PersonStanding,
} from "lucide-react";
import type { Activity as Workout } from "@/api/activities.query";
import { t } from "@/i18n";
import { formatNumber } from "@/i18n/format";
import type { AreaKey, Metric, MetricKey, Reading } from "@/lib/metrics";

/** One card of Home's score row: this week against last, from real data. */
export type Score = {
	key: string;
	title: string;
	icon: LucideIcon;
	tone: Metric["tone"];
	/** This week's figure; null when nothing was measured. */
	value: string | null;
	unit: string;
	trend: "up" | "down" | "flat" | null;
	/** How full the ring is, 0 to 1; what it counts is `ringMeans`. */
	ring: number;
	ringMeans: string;
	link:
		| { to: "/metric/$metric"; params: { metric: MetricKey } }
		| { to: "/area/$area"; params: { area: AreaKey } }
		| { to: "/exercise" };
};

const avg = (values: number[]) =>
	values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;

/** A change under 1% reads as steady, not as a move. */
function trendOf(now: number | null, before: number | null) {
	if (now === null || before === null || before === 0) return null;
	const change = (now - before) / Math.abs(before);
	return Math.abs(change) < 0.01 ? "flat" : change > 0 ? "up" : "down";
}

/**
 * The week is the last 7 days including today; the week before, the 7
 * before that. Each card says what its ring counts.
 */
export function weekScores(
	byEntity: Map<string, Reading[]>,
	workouts: Workout[],
	today = new Date(),
): Score[] {
	const week = (rows: Reading[], ago: 0 | 1) =>
		rows.filter((r) => {
			const days = differenceInCalendarDays(today, r.date);
			return days >= ago * 7 && days < (ago + 1) * 7;
		});
	const series = (entity: string) => byEntity.get(entity) ?? [];

	const sleep = series("sleep_score");
	const sleepNow = avg(week(sleep, 0).map((r) => r.value));

	const hrv = series("hrv_last_night_avg");
	const hrvWeek = week(hrv, 0);
	const low = series("hrv_balanced_low");
	const high = series("hrv_balanced_upper");
	const balanced = hrvWeek.filter((r) => {
		const same = (b: Reading) => b.date.getTime() === r.date.getTime();
		const lo = low.find(same);
		const hi = high.find(same);
		return lo && hi && r.value >= lo.value && r.value <= hi.value;
	}).length;

	const rhr = series("resting_heart_rate");
	const rhrWeek = week(rhr, 0);

	const weight = series("weight");
	const lastWeight = weight.at(-1);
	const weekBefore = lastWeight
		? weight
				.filter((r) => differenceInCalendarDays(lastWeight.date, r.date) >= 7)
				.at(-1)
		: undefined;

	const trainedWeek = (ago: 0 | 1) =>
		workouts.filter((w) => {
			const days = differenceInCalendarDays(today, parseISO(w.startTimeLocal));
			return days >= ago * 7 && days < (ago + 1) * 7;
		});
	const minutes = (ws: Workout[]) =>
		Math.round(ws.reduce((sum, w) => sum + (w.durationS ?? 0), 0) / 60);
	const trained = trainedWeek(0);
	const trainedBefore = trainedWeek(1);
	const trainingDays = new Set(
		trained.map((w) => w.startTimeLocal.slice(0, 10)),
	).size;

	const fixed = (v: number | null, digits = 0) =>
		v === null ? null : formatNumber(v, digits);

	return [
		{
			key: "sleep",
			title: t("home.scores.sleep"),
			icon: Moon,
			tone: "body",
			value: fixed(sleepNow),
			unit: t("home.scores.points"),
			trend: trendOf(sleepNow, avg(week(sleep, 1).map((r) => r.value))),
			ring: (sleepNow ?? 0) / 100,
			ringMeans: t("home.scores.ring.sleep"),
			link: { to: "/metric/$metric", params: { metric: "sleep" } },
		},
		{
			key: "recovery",
			title: t("home.scores.recovery"),
			icon: Activity,
			tone: "heart",
			value: fixed(avg(hrvWeek.map((r) => r.value))),
			unit: "ms",
			trend: trendOf(
				avg(hrvWeek.map((r) => r.value)),
				avg(week(hrv, 1).map((r) => r.value)),
			),
			ring: balanced / 7,
			ringMeans: t("home.scores.ring.recovery"),
			link: { to: "/metric/$metric", params: { metric: "hrv" } },
		},
		{
			key: "heart",
			title: t("home.scores.heart"),
			icon: Heart,
			tone: "heart",
			value: fixed(avg(rhrWeek.map((r) => r.value))),
			unit: "bpm",
			trend: trendOf(
				avg(rhrWeek.map((r) => r.value)),
				avg(week(rhr, 1).map((r) => r.value)),
			),
			ring: rhrWeek.length / 7,
			ringMeans: t("home.scores.ring.heart"),
			link: { to: "/area/$area", params: { area: "heart" } },
		},
		{
			key: "body",
			title: t("home.scores.body"),
			icon: PersonStanding,
			tone: "body",
			value: fixed(lastWeight?.value ?? null, 1),
			unit: "kg",
			trend: trendOf(lastWeight?.value ?? null, weekBefore?.value ?? null),
			ring: week(weight, 0).length / 7,
			ringMeans: t("home.scores.ring.body"),
			link: { to: "/area/$area", params: { area: "body" } },
		},
		{
			key: "training",
			title: t("home.scores.training"),
			icon: Dumbbell,
			tone: "body",
			value:
				trained.length || trainedBefore.length
					? formatNumber(minutes(trained))
					: null,
			unit: t("home.scores.minutes"),
			trend: trendOf(minutes(trained), minutes(trainedBefore) || null),
			ring: trainingDays / 7,
			ringMeans: t("home.scores.ring.training"),
			link: { to: "/exercise" },
		},
	];
}
