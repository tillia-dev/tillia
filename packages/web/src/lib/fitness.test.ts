import { describe, expect, test } from "bun:test";
import {
	formatForm,
	lastDays,
	needsSettlingNote,
	unscoredCount,
	unscoredNote,
} from "./fitness";

const days = [
	{ date: "2026-12-01", unscored: 2 },
	{ date: "2026-12-02", unscored: 0 },
	{ date: "2026-12-03", unscored: 1 },
];

describe("the chart's period", () => {
	test("is the latest days, and all of them when history is shorter", () => {
		expect(lastDays(days, 2)).toEqual(days.slice(1));
		expect(lastDays(days, 90)).toEqual(days);
	});

	test("counts only its own sessions without a load", () => {
		expect(unscoredCount(lastDays(days, 2))).toBe(1);
		expect(unscoredCount(days)).toBe(3);
	});

	test("says them in the right number", () => {
		expect(unscoredNote(1)).toStartWith("1 session in this period has ");
		expect(unscoredNote(3)).toStartWith("3 sessions in this period have ");
	});
});

test("form always carries its direction, with a true minus sign", () => {
	expect(formatForm(76.1, 71.7)).toBe("+4");
	expect(formatForm(60, 72.2)).toBe("\u221212");
	expect(formatForm(50.4, 49.6)).toBe("0");
	// 45.49 - 71.50 rounds to -26, but the page shows 45 and 72.
	expect(formatForm(45.485, 71.5)).toBe("\u221227");
});

describe("the ramp-up note", () => {
	test("shows while today is still unsettled", () => {
		expect(needsSettlingNote("2026-12-03", "2027-01-01", [])).toBe(true);
	});

	test("shows while unsettled days are on screen", () => {
		expect(needsSettlingNote("2026-12-22", "2026-12-02", days)).toBe(true);
	});

	test("goes once the period shown is all settled", () => {
		expect(needsSettlingNote("2026-12-22", "2026-12-01", days)).toBe(false);
	});
});
