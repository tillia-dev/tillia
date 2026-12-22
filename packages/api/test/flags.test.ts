/**
 * The early-warning flags must not cry wolf: one bad night, one signal, or
 * the luteal phase's ordinary heart-rate rise are not "getting ill", and a
 * heavy week is only "strain" against the member's own history and a falling
 * HRV. A flag that fires on noise teaches people to ignore it.
 */
import { describe, expect, test } from "bun:test";
import { addDays, analyse, type CycleDay } from "../src/lib/cycle";
import type { DayFeatures } from "../src/lib/features";
import { detectFlags, type LoadDay } from "../src/lib/flags";

const TODAY = "2026-11-10";
const RHR = 55;
const HRV = 50;
const RESP = 14;

type Night = { rhr?: number; hrvPct?: number; resp?: number; hrv?: number };

/** A night against fixed baselines: rhr and resp as rises, HRV as a % change. */
function night(date: string, n: Night = {}): DayFeatures {
	const f = (value: number | null, baseline: number, delta: number | null) => ({
		value,
		baseline,
		delta,
	});
	const empty = { value: null, baseline: null, delta: null };
	const hrvDelta = n.hrvPct !== undefined ? (HRV * n.hrvPct) / 100 : 0;
	return {
		date,
		resting_heart_rate: f(RHR + (n.rhr ?? 0), RHR, n.rhr ?? 0),
		hrv_last_night_avg: f(HRV + hrvDelta, HRV, hrvDelta),
		sleep_respiration_avg: f(RESP + (n.resp ?? 0), RESP, n.resp ?? 0),
		sleep_spo2_avg: empty,
		weight: empty,
	};
}

/** The nights ending today, oldest first; `last` are the final nights' deviations. */
function nights(count: number, last: Night[] = []): DayFeatures[] {
	return Array.from({ length: count }, (_, i) => {
		const fromEnd = count - 1 - i;
		return night(addDays(TODAY, -fromEnd), last[last.length - 1 - fromEnd]);
	});
}

const illness = (
	features: DayFeatures[],
	cycle: ReturnType<typeof analyse> | null = null,
) =>
	detectFlags({ features, cycle, loads: [], today: TODAY }).filter(
		(f) => f.kind === "illness",
	);

describe("illness", () => {
	test("two nights of raised resting heart rate and low HRV flag it, from the first night", () => {
		const bad = { rhr: 4, hrvPct: -15 };
		const [flag] = illness(nights(14, [bad, bad]));
		expect(flag).toMatchObject({
			kind: "illness",
			since: addDays(TODAY, -1),
		});
		expect(flag?.signals).toEqual([
			"resting heart rate 4 bpm above your usual",
			"HRV 15% below your usual",
		]);
	});

	test("one bad night is noise: a single night flags nothing", () => {
		expect(illness(nights(14, [{}, { rhr: 4, hrvPct: -15 }]))).toEqual([]);
	});

	test("two bad nights that are not in a row flag nothing", () => {
		const bad = { rhr: 4, hrvPct: -15 };
		expect(illness(nights(14, [bad, {}, bad]))).toEqual([]);
	});

	test("one signal alone, however long, flags nothing", () => {
		const rhrOnly = Array.from({ length: 6 }, () => ({ rhr: 6 }));
		const hrvOnly = Array.from({ length: 6 }, () => ({ hrvPct: -30 }));
		expect(illness(nights(14, rhrOnly))).toEqual([]);
		expect(illness(nights(14, hrvOnly))).toEqual([]);
	});

	test("a deviation that ended more than 3 days ago is over", () => {
		const bad = { rhr: 4, hrvPct: -15 };
		expect(illness(nights(14, [bad, bad, {}, {}, {}]))).toEqual([]);
		expect(illness(nights(14, [bad, bad, {}, {}]))).toHaveLength(1);
	});

	test("breathing rate counts as a signal on its own night", () => {
		const bad = { rhr: 3, resp: 1.0 };
		expect(illness(nights(14, [bad, bad]))[0]?.signals).toEqual([
			"resting heart rate 3 bpm above your usual",
			"breathing rate 1.0 breaths/min above your usual",
		]);
	});

	// The luteal phase raises resting HR on its own. Two members see the same
	// nights (RHR +4, HRV -10%); only the one whose cycles show a +2.5 bpm
	// step has that explained away, leaving RHR +1.5: one signal, no flag.
	describe("the luteal phase", () => {
		const cycleDays = (start: string, length = 28): CycleDay[] =>
			Array.from({ length }, (_, i) => ({
				date: addDays(start, i),
				temperatureC: i < 14 ? 36.3 : 36.65,
				flow: i < 4 ? "medium" : null,
				mucus: null,
				lhTest: null,
				notes: null,
			}));
		/** Resting HR 55, stepping to 57.5 after ovulation (day 14), as a cycle's nights. */
		const rhrNights = (start: string, length: number) =>
			Array.from({ length }, (_, i) => {
				const empty = { value: null, baseline: null, delta: null };
				return {
					date: addDays(start, i),
					resting_heart_rate: { ...empty, value: i < 14 ? 55 : 57.5 },
					hrv_last_night_avg: empty,
					sleep_respiration_avg: empty,
					sleep_spo2_avg: empty,
					weight: empty,
				};
			});
		// Three complete cycles, then the current one from 10-24: ovulation 11-06.
		const days = [
			"2026-08-01",
			"2026-08-29",
			"2026-09-26",
			"2026-10-24",
		].flatMap((s) => cycleDays(s));
		const cycleOf = (heartRateThrough: string) => {
			const past = ["2026-08-01", "2026-08-29", "2026-09-26", "2026-10-24"]
				.flatMap((s) => rhrNights(s, 28))
				.filter((f) => f.date <= heartRateThrough);
			return analyse(days, TODAY, past);
		};
		const lutealCycle = cycleOf("2026-11-10");
		const bad = { rhr: 4, hrvPct: -10 };

		test("the cycles' own heart-rate step is measured", () => {
			const done = lutealCycle.cycles.slice(0, 3);
			for (const c of done) expect(c.restingHrShiftBpm).toBeCloseTo(2.5);
		});

		test("a +4 bpm rise with HRV -10% is not illness for a member whose cycles step +2.5", () => {
			expect(illness(nights(14, [bad, bad]), lutealCycle)).toEqual([]);
		});

		test("the same numbers flag a member with no cycle data", () => {
			expect(illness(nights(14, [bad, bad]), null)).toHaveLength(1);
		});

		test("the same numbers flag outside the luteal phase", () => {
			const early = detectFlags({
				features: nights(14, [bad, bad]).map((f, i, all) => ({
					...f,
					date: addDays("2026-10-28", i - all.length + 1),
				})),
				cycle: lutealCycle,
				loads: [],
				today: "2026-10-28", // the follicular phase of the current cycle
			});
			expect(early).toHaveLength(1);
		});

		test("a real illness in the luteal phase (RHR +6) still flags", () => {
			const sick = { rhr: 6, hrvPct: -10 };
			const [flag] = illness(nights(14, [sick, sick]), lutealCycle);
			expect(flag?.signals[0]).toBe(
				"resting heart rate 4 bpm above your usual",
			);
		});

		test("without a step of its own the current cycle borrows the mean of past ones", () => {
			// No heart-rate data after 10-23: the current cycle has no step.
			const borrowed = cycleOf("2026-10-23");
			expect(borrowed.cycles.at(-1)?.restingHrShiftBpm).toBeNull();
			expect(illness(nights(14, [bad, bad]), borrowed)).toEqual([]);
		});

		test("with no step anywhere there is nothing to subtract", () => {
			const unmeasured = analyse(days, TODAY, []);
			expect(illness(nights(14, [bad, bad]), unmeasured)).toHaveLength(1);
		});
	});
});

describe("strain", () => {
	/** `perDay` of load every day for `days` days ending today. */
	const load = (days: number, perDay: number, from = 0): LoadDay[] =>
		Array.from({ length: days }, (_, i) => ({
			date: addDays(TODAY, -(i + from)),
			load: perDay,
		}));
	// Four weeks at 100/day, but the last week at 200/day: a 2x spike, ratio
	// 1.6 against the 4-week average (which the spike itself lifts).
	const spike = [...load(7, 200), ...load(21, 100, 7)];
	const falling = nights(14, [
		{ hrvPct: 3 },
		{ hrvPct: -8 },
		{ hrvPct: -5 },
		{ hrvPct: -12 },
		{ hrvPct: -9 },
	]);
	const steady = nights(14, [
		{ hrvPct: 3 },
		{ hrvPct: 2 },
		{ hrvPct: -5 },
		{ hrvPct: 4 },
		{ hrvPct: 1 },
	]);
	const strain = (features: DayFeatures[], loads: LoadDay[]) =>
		detectFlags({ features, cycle: null, loads, today: TODAY }).filter(
			(f) => f.kind === "strain",
		);

	test("a 2x load spike with HRV below baseline on most recent nights flags", () => {
		const [flag] = strain(falling, spike);
		expect(flag).toMatchObject({ kind: "strain", since: addDays(TODAY, -3) });
		expect(flag?.signals).toEqual([
			"training load this week 1.6× your 4-week average",
			"HRV below your usual on 4 of the last 5 nights",
		]);
	});

	test("the same spike with steady HRV is training, not strain", () => {
		expect(strain(steady, spike)).toEqual([]);
	});

	test("an even load is no spike, whatever HRV does", () => {
		expect(strain(falling, load(28, 100))).toEqual([]);
	});

	test("no load history means nothing to compare with: no flag", () => {
		expect(strain(falling, [])).toEqual([]);
		expect(strain(falling, load(1, 0.2))).toEqual([]);
	});

	// Syncing every sport brings in walks and other light sessions: what one
	// adds to next to nothing is not a training spike.
	test("one easy session after a month off is not a spike", () => {
		expect(strain(falling, load(1, 120))).toEqual([]);
	});

	test("a light walker's slightly longer walk is not a spike", () => {
		// 20 a week, then 40: a ratio of 1.6, over a base of 60.
		const walks = [
			[0, 40],
			[7, 20],
			[14, 20],
			[21, 20],
		].flatMap(([ago = 0, perDay = 0]) => load(1, perDay, ago));
		expect(strain(falling, walks)).toEqual([]);
	});

	test("one big week before the break is no habit to compare with", () => {
		expect(strain(falling, [...load(1, 200), ...load(1, 150, 10)])).toEqual([]);
	});

	test("two weeks of the three are enough of a habit", () => {
		// 60 + 60 before, 90 this week: 90 / (210 / 4) = 1.7.
		const loads = [...load(1, 90), ...load(1, 60, 8), ...load(1, 60, 15)];
		expect(strain(falling, loads)).toHaveLength(1);
	});
});
