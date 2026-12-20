/**
 * What the cycle model and the illness/overtraining flags read: each day
 * against the member's own recent norm. The baseline must be honest (never
 * built from the day it judges, never confident on thin history) or every
 * flag built on it lies.
 */
import { describe, expect, test } from "bun:test";
import dayjs from "dayjs";
import { addDays } from "../src/lib/cycle";
import {
	dailyFeatures,
	type FeatureObservation,
	type FeatureType,
} from "../src/lib/features";

/** A Garmin daily reading: stamped at local midnight of its day. */
const garmin = (
	type: FeatureType,
	date: string,
	value: number,
): FeatureObservation => ({ type, value, observedAt: dayjs(date).toDate() });

/** `values` on consecutive days from `start`; a null leaves the day empty. */
const series = (type: FeatureType, start: string, values: (number | null)[]) =>
	values.flatMap((v, i) =>
		v === null ? [] : [garmin(type, addDays(start, i), v)],
	);

const rhr = (obs: FeatureObservation[], date: string) =>
	dailyFeatures(obs, date, date)[0]?.resting_heart_rate;

describe("dailyFeatures", () => {
	test("a +3 bpm rise on a stable baseline reads as delta 3", () => {
		const obs = [
			...series("resting_heart_rate", "2026-10-01", Array(28).fill(52)),
			garmin("resting_heart_rate", "2026-10-29", 55),
		];
		expect(rhr(obs, "2026-10-29")).toEqual({
			value: 55,
			baseline: 52,
			delta: 3,
		});
	});

	test("the day is not in its own baseline: a spike must not dilute itself", () => {
		const history = series("resting_heart_rate", "2026-10-01", [
			...Array(10).fill(50),
			...Array(9).fill(60),
		]);
		const f = rhr(
			[...history, garmin("resting_heart_rate", "2026-10-20", 200)],
			"2026-10-20",
		);
		// Median of the 19 days before is 50; had the spike joined them it
		// would read 55 and the delta would shrink.
		expect(f?.baseline).toBe(50);
		expect(f?.delta).toBe(150);
	});

	test("thin history gives a null baseline, not a confident number", () => {
		const history = (n: number) =>
			series("resting_heart_rate", "2026-10-01", Array(n).fill(52));
		const nine = rhr(
			[...history(9), garmin("resting_heart_rate", "2026-10-10", 60)],
			"2026-10-10",
		);
		expect(nine).toEqual({ value: 60, baseline: null, delta: null });
		const ten = rhr(
			[...history(10), garmin("resting_heart_rate", "2026-10-11", 60)],
			"2026-10-11",
		);
		expect(ten).toEqual({ value: 60, baseline: 52, delta: 8 });
	});

	test("only the 28 days before count: older readings have aged out", () => {
		const old = series("resting_heart_rate", "2026-08-01", Array(20).fill(80));
		const recent = series(
			"resting_heart_rate",
			"2026-10-01",
			Array(10).fill(52),
		);
		expect(rhr([...old, ...recent], "2026-10-11")?.baseline).toBe(52);
	});

	test("missing days don't shift dates: every date in range has an entry", () => {
		const obs = [
			garmin("resting_heart_rate", "2026-10-01", 50),
			garmin("resting_heart_rate", "2026-10-04", 54),
		];
		const days = dailyFeatures(obs, "2026-10-01", "2026-10-05");
		expect(days.map((d) => d.date)).toEqual([
			"2026-10-01",
			"2026-10-02",
			"2026-10-03",
			"2026-10-04",
			"2026-10-05",
		]);
		expect(days.map((d) => d.resting_heart_rate.value)).toEqual([
			50,
			null,
			null,
			54,
			null,
		]);
	});

	test("the median shrugs off one bad night where a mean would not", () => {
		const obs = series("hrv_last_night_avg", "2026-10-01", [
			...Array(14).fill(60),
			5,
			...Array(13).fill(60),
		]);
		expect(
			dailyFeatures(obs, "2026-10-29", "2026-10-29")[0]?.hrv_last_night_avg
				.baseline,
		).toBe(60);
	});

	test("a weigh-in lands on the day it was taken; the latest of the day counts", () => {
		const weighIn = (at: string, value: number): FeatureObservation => ({
			type: "weight",
			value,
			observedAt: dayjs(at).toDate(),
		});
		const obs = [
			weighIn("2026-10-10 07:30", 71.2),
			weighIn("2026-10-10 21:45", 72.0),
			weighIn("2026-10-11 00:05", 71.0),
		];
		const days = dailyFeatures(obs, "2026-10-10", "2026-10-11");
		expect(days.map((d) => d.weight.value)).toEqual([72.0, 71.0]);
	});

	test("metrics are independent and unknown types are ignored", () => {
		const obs = [
			...series("sleep_spo2_avg", "2026-10-01", Array(12).fill(96)),
			garmin("sleep_spo2_avg", "2026-10-13", 93),
			{
				type: "heart_rate",
				value: 140,
				observedAt: dayjs("2026-10-13").toDate(),
			},
		];
		const [day] = dailyFeatures(obs, "2026-10-13", "2026-10-13");
		expect(day?.sleep_spo2_avg).toEqual({ value: 93, baseline: 96, delta: -3 });
		expect(day?.resting_heart_rate).toEqual({
			value: null,
			baseline: null,
			delta: null,
		});
	});
});
