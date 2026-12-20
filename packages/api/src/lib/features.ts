/**
 * Per-day overnight features: for each tracked metric, the day's value, the
 * member's own baseline and how far the day sits from it. A rise in resting
 * heart rate or a drop in HRV against one's own norm is the signal the cycle
 * model and the illness/overtraining flags read; a population range says
 * nothing about this person.
 *
 * Pure: no database. The loader is in ./features-store.
 */
import dayjs from "dayjs";
import { addDays } from "./cycle";

export const featureTypes = [
	"resting_heart_rate",
	"hrv_last_night_avg",
	"sleep_respiration_avg",
	"sleep_spo2_avg",
	"weight",
] as const;
export type FeatureType = (typeof featureTypes)[number];

export type Feature = {
	value: number | null;
	baseline: number | null;
	delta: number | null;
};
export type DayFeatures = { date: string } & Record<FeatureType, Feature>;
export type FeatureObservation = {
	type: string;
	value: number;
	observedAt: Date;
};

/** The days before a date the baseline looks at, the date itself excluded. */
export const BASELINE_DAYS = 28;
/** Fewer values than this in the window and there is no baseline. */
export const MIN_BASELINE_VALUES = 10;

/**
 * A timestamp belongs to its calendar date in the server's local time, the
 * way the trends and the MCP tools date observations (`dayjs(d).format(...)`).
 * Garmin stamps its daily metrics at local midnight of the day they
 * describe, so they land on that day; a Withings weigh-in keeps its real
 * time and lands on the day it was taken. Several readings on one day (only
 * weight has them): the latest wins.
 */
const dateOf = (at: Date) => dayjs(at).format("YYYY-MM-DD");

const median = (xs: number[]) => {
	const s = [...xs].sort((a, b) => a - b);
	const mid = s.length >> 1;
	return s.length % 2
		? (s[mid] as number)
		: ((s[mid - 1] as number) + (s[mid] as number)) / 2;
};

/** One entry per calendar date from `from` to `to` (YYYY-MM-DD, inclusive). */
export function dailyFeatures(
	observations: FeatureObservation[],
	from: string,
	to: string,
): DayFeatures[] {
	const byType = new Map<FeatureType, Map<string, number>>(
		featureTypes.map((t) => [t, new Map()]),
	);
	for (const o of [...observations].sort(
		(a, b) => a.observedAt.getTime() - b.observedAt.getTime(),
	)) {
		byType.get(o.type as FeatureType)?.set(dateOf(o.observedAt), o.value);
	}

	const days: DayFeatures[] = [];
	for (let date = from; date <= to; date = addDays(date, 1)) {
		const day = { date } as DayFeatures;
		for (const type of featureTypes) {
			const series = byType.get(type) as Map<string, number>;
			const value = series.get(date) ?? null;
			const window: number[] = [];
			for (let i = 1; i <= BASELINE_DAYS; i++) {
				const v = series.get(addDays(date, -i));
				if (v !== undefined) window.push(v);
			}
			const baseline =
				window.length >= MIN_BASELINE_VALUES ? median(window) : null;
			day[type] = {
				value,
				baseline,
				delta: value !== null && baseline !== null ? value - baseline : null,
			};
		}
		days.push(day);
	}
	return days;
}
