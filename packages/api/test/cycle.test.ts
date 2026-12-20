/**
 * What the Cycle page and the agent tell her rests on these: a cycle starts
 * with real bleeding, ovulation is only "confirmed" by a sustained
 * temperature rise, and predictions follow her own history once she has one.
 */
import { describe, expect, test } from "bun:test";
import { addDays, analyse, type CycleDay } from "../src/lib/cycle";
import type { DayFeatures } from "../src/lib/features";

const day = (date: string, fields: Partial<CycleDay> = {}): CycleDay => ({
	date,
	temperatureC: null,
	flow: null,
	mucus: null,
	lhTest: null,
	notes: null,
	...fields,
});

/** A period of `bleed` days from `start`, then a temperature every day. */
function cycle(start: string, length: number, temps: number[], bleed = 4) {
	return Array.from({ length }, (_, i) =>
		day(addDays(start, i), {
			flow: i < bleed ? "medium" : null,
			temperatureC: temps[i] ?? null,
		}),
	);
}

// Low phase 36.3, rise on cycle day 15 to 36.6+: ovulation on day 14.
const biphasic = (length: number) =>
	Array.from({ length }, (_, i) => (i < 14 ? 36.3 : 36.65));

describe("analyse", () => {
	test("the temperature shift confirms ovulation the day before it", () => {
		const s = analyse(cycle("2026-10-01", 28, biphasic(28)), "2026-10-28");
		expect(s.cycles[0]).toMatchObject({
			start: "2026-10-01",
			ovulation: "2026-10-14",
			coverlineC: 36.3,
		});
	});

	test("a rise too small or too short confirms nothing", () => {
		const small = Array.from({ length: 28 }, (_, i) => (i < 14 ? 36.3 : 36.4));
		const blip = biphasic(28).map((t, i) => (i > 15 ? 36.3 : t));
		for (const temps of [small, blip])
			expect(
				analyse(cycle("2026-10-01", 28, temps), "2026-10-28").cycles[0]
					?.ovulation,
			).toBeNull();
	});

	test("spotting, or bleeding within the same period, starts no new cycle", () => {
		const days = [
			...cycle("2026-10-01", 5, [], 3),
			day("2026-10-05", { flow: "light" }), // a day's gap: same period
			day("2026-10-15", { flow: "spotting" }),
		];
		const s = analyse(days, "2026-10-20");
		expect(s.cycles.map((c) => c.start)).toEqual(["2026-10-01"]);
		expect(s.cycles[0]?.periodDays).toBe(5);
	});

	test("predictions use her own cycle length and luteal phase once known", () => {
		// Two 30-day cycles, ovulating on day 14 (luteal phase 16 days), then a new one.
		const days = [
			...cycle("2026-09-01", 30, biphasic(30)),
			...cycle("2026-10-01", 30, biphasic(30)),
			...cycle("2026-10-31", 3, []),
		];
		const s = analyse(days, "2026-11-04");
		expect(s.averageLength).toBe(30);
		expect(s.averageLuteal).toBe(16);
		expect(s.current).toEqual({
			start: "2026-10-31",
			day: 5,
			ovulation: null,
			ovulationSource: null,
			ovulationWindow: null,
			agreeing: [],
			nextPeriod: "2026-11-30",
			// Day 14, as in her last cycles.
			predictedOvulation: "2026-11-13",
			fertileWindow: { start: "2026-11-08", end: "2026-11-14" },
		});
	});

	test("with no history, the textbook 28-day cycle ovulating on day 14", () => {
		const s = analyse(cycle("2026-11-01", 2, []), "2026-11-02");
		expect(s.current?.nextPeriod).toBe("2026-11-29");
		expect(s.current?.predictedOvulation).toBe("2026-11-14");
	});
});

/** Deterministic noise in [-1, 1]. */
function rng(seed: number) {
	let a = seed;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
	};
}

const empty = { value: null, baseline: null, delta: null };
const feature = (value: number | null) => ({ ...empty, value });

/**
 * Nightly features for `length` days from `start`: resting heart rate 55 up to
 * (and including) the ovulation day, then `rise` higher; HRV drops with it.
 * `ovDay` is the 1-based cycle day of ovulation; null means no step at all.
 */
function nights(
	start: string,
	length: number,
	ovDay: number | null,
	{ rise = 2, noise = 0.8, hrvDrop = 8, seed = 1 } = {},
): DayFeatures[] {
	const r = rng(seed);
	return Array.from({ length }, (_, i) => {
		const high = ovDay !== null && i + 1 > ovDay;
		return {
			date: addDays(start, i),
			resting_heart_rate: feature(55 + (high ? rise : 0) + r() * noise),
			hrv_last_night_avg: feature(60 - (high ? hrvDrop : 0) + r() * 3),
			sleep_respiration_avg: feature(null),
			sleep_spo2_avg: feature(null),
			weight: feature(null),
		};
	});
}

const flowOnly = (start: string, length: number) => cycle(start, length, []);

describe("resting heart rate shift", () => {
	test("a clear +2 bpm luteal rise is found within 2 days of the true ovulation", () => {
		// Several seeds: the claim must hold for noise, not one lucky draw.
		for (let seed = 1; seed <= 20; seed++) {
			const s = analyse(
				flowOnly("2026-10-01", 28),
				"2026-10-28",
				nights("2026-10-01", 28, 14, { seed }),
			);
			const c = s.cycles[0];
			expect(c?.ovulationSource).toBe("heart_rate");
			expect(
				Math.abs(
					Date.parse(c?.ovulation as string) - Date.parse("2026-10-14"),
				) / 86_400_000,
			).toBeLessThanOrEqual(2);
			// HRV fell with it: the narrower margin and a named corroboration.
			expect(c?.ovulationWindow).toEqual({
				start: addDays(c?.ovulation as string, -2),
				end: addDays(c?.ovulation as string, 2),
			});
			expect(c?.agreeing).toContain("hrv");
		}
	});

	test("without HRV backing, the window is wider and says so", () => {
		const f = nights("2026-10-01", 28, 14, { hrvDrop: 0, noise: 0.5 }).map(
			(d) => ({ ...d, hrv_last_night_avg: feature(60) }),
		);
		const c = analyse(flowOnly("2026-10-01", 28), "2026-10-28", f).cycles[0];
		expect(c?.ovulationSource).toBe("heart_rate");
		const o = c?.ovulation as string;
		expect(c?.ovulationWindow).toEqual({
			start: addDays(o, -3),
			end: addDays(o, 3),
		});
		expect(c?.agreeing).not.toContain("hrv");
	});

	test("a flat, noisy resting heart rate claims nothing", () => {
		// ±1.5 bpm of noise and no step: chance alone must not look like ovulation.
		let claims = 0;
		for (let seed = 1; seed <= 200; seed++) {
			const s = analyse(
				flowOnly("2026-10-01", 28),
				"2026-10-28",
				nights("2026-10-01", 28, null, { noise: 1.5, seed }),
			);
			if (s.cycles[0]?.ovulation) claims++;
		}
		expect(claims).toBe(0);
	});

	test("the current cycle with only 3 high nights claims nothing, 4 may", () => {
		const run = (today: string, ovDay: number) => {
			const s = analyse(
				flowOnly("2026-10-01", 17),
				today,
				nights("2026-10-01", Number(today.slice(8)), ovDay, { noise: 0.3 }),
			);
			return s.current?.ovulation ?? null;
		};
		// Cycle day 17 with ovulation on day 14: 3 high nights.
		expect(run("2026-10-17", 14)).toBeNull();
		// Day 18: 4 high nights.
		expect(run("2026-10-18", 14)).toBe("2026-10-14");
	});

	test("nights without data are skipped, not counted as low", () => {
		const f = nights("2026-10-01", 28, 14, { noise: 0.3 }).map((d, i) =>
			i % 3 === 0 ? { ...d, resting_heart_rate: feature(null) } : d,
		);
		const c = analyse(flowOnly("2026-10-01", 28), "2026-10-28", f).cycles[0];
		expect(c?.ovulation).toBe("2026-10-14");
	});

	test("a wearable-only cycle moves the luteal average and the next period", () => {
		// Two 30-day cycles ovulating on day 18 by heart rate: luteal 12, not the default 14.
		// The new cycle (day 23 today) has ovulated on day 16 by heart rate too.
		const days = [
			...flowOnly("2026-09-01", 30),
			...flowOnly("2026-10-01", 30),
			...flowOnly("2026-10-31", 23),
		];
		const features = [
			...nights("2026-09-01", 30, 18, { noise: 0.3, seed: 3 }),
			...nights("2026-10-01", 30, 18, { noise: 0.3, seed: 4 }),
			...nights("2026-10-31", 23, 15, { noise: 0.3, seed: 5 }),
		];
		const without = analyse(days, "2026-11-22");
		const withHr = analyse(days, "2026-11-22", features);
		expect(without.averageLuteal).toBe(14);
		expect(withHr.averageLuteal).toBe(12);
		// Without it the new period is due at the average length; with the
		// confirmed ovulation (11-14) it is that plus her luteal phase.
		expect(without.current?.nextPeriod).toBe("2026-11-30");
		expect(withHr.current?.ovulation).toBe("2026-11-14");
		expect(withHr.current?.nextPeriod).toBe("2026-11-27");
	});

	test("no features gives exactly the old results", () => {
		const days = cycle("2026-10-01", 28, biphasic(28));
		const s = analyse(days, "2026-10-28");
		expect(analyse(days, "2026-10-28", [])).toEqual(s);
		expect(s.cycles[0]).toMatchObject({
			ovulation: "2026-10-14",
			ovulationSource: "temperature",
			ovulationWindow: { start: "2026-10-13", end: "2026-10-15" },
			agreeing: [],
		});
	});
});

describe("fusing the signals", () => {
	// Heart rate says ovulation on day 16, temperature day 14, LH positive day 10 (so day 11).
	const fused = () => {
		const days = cycle("2026-10-01", 28, biphasic(28)).map((d) =>
			d.date === "2026-10-10" ? { ...d, lhTest: "positive" as const } : d,
		);
		return analyse(
			days,
			"2026-10-28",
			nights("2026-10-01", 28, 16, { noise: 0.3 }),
		).cycles[0];
	};

	test("LH beats temperature beats heart rate when they disagree", () => {
		const c = fused();
		expect(c?.ovulation).toBe("2026-10-11");
		expect(c?.ovulationSource).toBe("lh");
		expect(c?.ovulationWindow).toEqual({
			start: "2026-10-10",
			end: "2026-10-12",
		});
		// Temperature (day 14) and heart rate (day 15) are more than 2 days from day 11.
		expect(c?.agreeing).toEqual([]);

		const noLh = analyse(
			cycle("2026-10-01", 28, biphasic(28)),
			"2026-10-28",
			nights("2026-10-01", 28, 16, { noise: 0.3 }),
		).cycles[0];
		expect(noLh?.ovulationSource).toBe("temperature");
		expect(noLh?.ovulation).toBe("2026-10-14");
		expect(noLh?.agreeing).toEqual(["heart_rate"]);
	});

	test("agreeing sources are listed, peak mucus agrees but never sets the date", () => {
		const days = cycle("2026-10-01", 28, biphasic(28)).map((d) =>
			d.date === "2026-10-13" ? { ...d, mucus: "eggwhite" as const } : d,
		);
		const c = analyse(
			days,
			"2026-10-28",
			nights("2026-10-01", 28, 14, { noise: 0.3 }),
		).cycles[0];
		expect(c?.ovulationSource).toBe("temperature");
		expect(c?.agreeing).toEqual(["heart_rate", "mucus"]);

		const mucusOnly = analyse(
			flowOnly("2026-10-01", 28).map((d) =>
				d.date === "2026-10-13" ? { ...d, mucus: "eggwhite" as const } : d,
			),
			"2026-10-28",
		).cycles[0];
		expect(mucusOnly?.ovulation).toBeNull();
	});
});
