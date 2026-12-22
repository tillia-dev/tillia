/**
 * The fitness model draws a member's training as two lines, so its arithmetic
 * is pinned to numbers worked by hand: a changed time constant, a skipped rest
 * day or a guessed load for an unscored session would move them.
 *
 * Per day: x = x * e^(-1/N) + load * (1 - e^(-1/N)), N = 42 for fitness and 7
 * for fatigue. e^(-1/42) = 0.976472 and e^(-1/7) = 0.866878.
 */
import { describe, expect, test } from "bun:test";
import { fitnessModel } from "../src/lib/fitness";

describe("fitnessModel", () => {
	test("one session, then rest days that are still there and decay", () => {
		const { days } = fitnessModel(
			[{ date: "2026-01-01", load: 100 }],
			"2026-01-03",
		);
		expect(days.map((d) => [d.date, d.load])).toEqual([
			["2026-01-01", 100],
			["2026-01-02", 0],
			["2026-01-03", 0],
		]);
		// Day 1: 100 * (1 - 0.976472) = 2.3528; 100 * (1 - 0.866878) = 13.3122.
		expect(days[0]?.fitness).toBeCloseTo(2.3528, 3);
		expect(days[0]?.fatigue).toBeCloseTo(13.3122, 3);
		// Form is the same day's difference: 2.3528 - 13.3122.
		expect(days[0]?.form).toBeCloseTo(-10.9594, 3);
		// Day 2: 2.3528 * 0.976472 = 2.2975; 13.3122 * 0.866878 = 11.5401.
		expect(days[1]?.fitness).toBeCloseTo(2.2975, 3);
		expect(days[1]?.fatigue).toBeCloseTo(11.5401, 3);
		// Day 3: 2.2975 * 0.976472 = 2.2434; 11.5401 * 0.866878 = 10.0038.
		expect(days[2]?.fitness).toBeCloseTo(2.2434, 3);
		expect(days[2]?.fatigue).toBeCloseTo(10.0038, 3);
	});

	test("a day's sessions sum, and one without a load is counted, not guessed", () => {
		const { days } = fitnessModel(
			[
				{ date: "2026-01-01", load: 60 },
				{ date: "2026-01-01", load: 40 },
				{ date: "2026-01-01", load: null },
				{ date: "2026-01-02", load: null },
			],
			"2026-01-02",
		);
		expect(days[0]).toMatchObject({ load: 100, unscored: 1 });
		expect(days[0]?.fitness).toBeCloseTo(2.3528, 3);
		expect(days[1]).toMatchObject({ load: 0, unscored: 1 });
		expect(days[1]?.fatigue).toBeCloseTo(11.5401, 3);
	});

	test("starts at the first load above zero", () => {
		const { start, days } = fitnessModel(
			[
				{ date: "2025-12-01", load: null },
				{ date: "2025-12-02", load: 0 },
				{ date: "2026-01-01", load: 100 },
			],
			"2026-01-01",
		);
		expect(start).toBe("2026-01-01");
		expect(days).toHaveLength(1);
	});

	test("no scored session, no model", () => {
		expect(
			fitnessModel([{ date: "2026-01-01", load: null }], "2026-02-01"),
		).toEqual({ start: null, settledOn: null, days: [] });
	});

	test("sessions after today are not the past", () => {
		expect(
			fitnessModel([{ date: "2026-01-02", load: 100 }], "2026-01-01").days,
		).toEqual([]);
	});

	test("settles two fitness time constants (84 days) after the start", () => {
		// 30 days to 31 January, 58 to 28 February, 84 to 26 March.
		expect(
			fitnessModel([{ date: "2026-01-01", load: 1 }], "2026-01-01").settledOn,
		).toBe("2026-03-26");
	});
});
