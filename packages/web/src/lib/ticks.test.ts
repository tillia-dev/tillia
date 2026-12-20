import { describe, expect, test } from "bun:test";
import { niceTicks } from "./ticks";

describe("niceTicks", () => {
	test("labels an axis in round, evenly spaced steps", () => {
		// The elevation of a run, which Recharts labelled 62/70/78/91.
		expect(niceTicks(66.4, 86.2)?.ticks).toEqual([60, 70, 80, 90]);
	});

	test("never takes a positive series below zero", () => {
		// Stride length, about a metre: a fixed ±5 pad gave it −4 to 6.
		const stride = niceTicks(1.05, 1.18);
		expect(stride?.domain[0]).toBeGreaterThanOrEqual(0);
		expect(stride?.domain[0]).toBeLessThanOrEqual(1.05);
		expect(stride?.domain[1]).toBeGreaterThanOrEqual(1.18);
	});

	test("whole-number readings get whole-number ticks", () => {
		// Resting heart rate, 41 to 48 bpm: 42.5 bpm is no reading anyone has.
		for (const t of niceTicks(41, 48)?.ticks ?? [])
			expect(Number.isInteger(t)).toBe(true);
	});

	test("a flat series still gets an axis around it", () => {
		// Visceral fat sits at 1 for months: it reads 0 to 2, not −1 to 3.
		expect(niceTicks(1, 1)?.domain).toEqual([0, 2]);
	});

	test("ticks are exact decimals, not floating point leftovers", () => {
		for (const t of niceTicks(0.1, 0.4)?.ticks ?? [])
			expect(String(t).length).toBeLessThan(6);
	});
});
