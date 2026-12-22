import { describe, expect, test } from "bun:test";
import { formatForm, lastDays } from "./fitness";

const days = [
	{ date: "2026-12-01" },
	{ date: "2026-12-02" },
	{ date: "2026-12-03" },
];

describe("the chart's period", () => {
	test("is the latest days, and all of them when history is shorter", () => {
		expect(lastDays(days, 2)).toEqual(days.slice(1));
		expect(lastDays(days, 90)).toEqual(days);
	});
});

test("form always carries its direction, with a true minus sign", () => {
	expect(formatForm(76.1, 71.7)).toBe("+4");
	expect(formatForm(60, 72.2)).toBe("\u221212");
	expect(formatForm(50.4, 49.6)).toBe("0");
	// 45.49 - 71.50 rounds to -26, but the page shows 45 and 72.
	expect(formatForm(45.485, 71.5)).toBe("\u221227");
});
