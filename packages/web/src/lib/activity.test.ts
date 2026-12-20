import { describe, expect, test } from "bun:test";
import { monthGroupLabel } from "./activity";

describe("monthGroupLabel", () => {
	const now = new Date("2026-12-20T12:00:00Z");

	test("yesterday is this month, not 'last month'", () => {
		expect(monthGroupLabel("2026-12-19T08:48:00Z", now)).toBe("December");
	});

	test("an earlier month of this year is named without a year", () => {
		expect(monthGroupLabel("2026-11-30T23:00:00Z", now)).toBe("November");
	});

	test("the same month a year ago carries its year, so it can't pass for this one", () => {
		expect(monthGroupLabel("2025-12-19T08:48:00Z", now)).toBe("December 2025");
	});
});
