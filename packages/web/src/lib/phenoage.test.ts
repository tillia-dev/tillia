import { describe, expect, test } from "bun:test";
import { phenoAge } from "./phenoage";

const DAY = "2026-11-03T08:30:00.000Z";
const today = new Date("2026-11-22T10:00:00Z");
const panel = (over: Record<string, number | null> = {}, date = DAY) =>
	Object.entries({
		albumin: 46,
		creatinine: 82,
		glucose: 4.8,
		crp: 0.8,
		mcv: 89,
		rdw: 12.6,
		alp: 62,
		"white-blood-cells": 5.8,
		lymphocytes: 2.0,
		...over,
	}).flatMap(([key, value]) =>
		value === null
			? []
			: [
					{
						key,
						latest: { value, collectedAt: date, flag: null, documentId: "d" },
					},
				],
	);

describe("biological age estimate", () => {
	test("a healthy panel lands near the person's age, not far from it", () => {
		const r = phenoAge(panel(), "1994-03-12", today);
		if (!r.ok) throw new Error("expected an estimate");
		expect(Math.abs(r.delta)).toBeLessThan(10);
		// 32 on the day of the draw, not on the day of looking.
		expect(r.chronological).toBeCloseTo(32.64, 1);
	});

	test("worse inflammation and wider red-cell spread read older, never younger", () => {
		const base = phenoAge(panel(), "1994-03-12", today);
		const worse = phenoAge(panel({ crp: 8, rdw: 15 }), "1994-03-12", today);
		if (!base.ok || !worse.ok) throw new Error("expected estimates");
		expect(worse.age).toBeGreaterThan(base.age);
	});

	// The formula takes ln(CRP in mg/dL); the dialog lists each input beside
	// its unit, so it must show the CRP the lab printed, not the log.
	test("CRP is shown as measured, in mg/L, while the formula still uses its log", () => {
		const r = phenoAge(panel({ crp: 0.6 }), "1994-03-12", today);
		if (!r.ok) throw new Error("expected an estimate");
		expect(r.inputs.find((i) => i.key === "crp")?.value).toBe(0.6);
		const higher = phenoAge(panel({ crp: 6 }), "1994-03-12", today);
		if (!higher.ok) throw new Error("expected an estimate");
		// Ten times the CRP is ln(10) on the log scale: weight 0.0954 × 2.303.
		expect(higher.age).toBeGreaterThan(r.age);
	});

	test("a missing input gives no number, and names what is missing", () => {
		const r = phenoAge(panel({ crp: null }), "1994-03-12", today);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.needs).toEqual(["CRP"]);
	});

	test("lymphocytes need the white-cell count too: one alone is not a percentage", () => {
		const r = phenoAge(
			panel({ "white-blood-cells": null }),
			"1994-03-12",
			today,
		);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.needs).toContain("Lymphocytes");
	});

	test("results older than 18 months don't count as now", () => {
		const r = phenoAge(
			panel({}, "2025-03-01T08:00:00.000Z"),
			"1994-03-12",
			today,
		);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.inputs.every((i) => i.status === "stale")).toBe(true);
	});

	test("without a birth date there is nothing to compare with", () => {
		const r = phenoAge(panel(), null, today);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.needs).toEqual(["birth date in Settings"]);
	});
});
