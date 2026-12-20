/**
 * All data's cards for what a WHOOP export brings: each new type in an area
 * of its own kind rather than lumped into Other, and calories drawn as one
 * total when there's no Garmin split to stack (empty parts drew nothing).
 */
import { describe, expect, test } from "bun:test";
import type { DataType } from "@/api/trends.query";
import { dataAreas, rawMetric } from "./metrics";

const type = (t: string, unit = "kcal"): DataType => ({
	type: t,
	source: "whoop",
	label: t,
	unit,
	count: 1,
	first: null,
	last: null,
	inferred: false,
});

describe("WHOOP's types on All data", () => {
	test("each lands in an area", () => {
		const placed = dataAreas.flatMap((a) => a.types);
		for (const t of [
			"recovery_score",
			"strain",
			"skin_temp",
			"skin_temp_deviation",
			"sleep_efficiency",
			"heart_rate_avg",
		])
			expect(placed).toContain(t);
	});

	test("calories stack resting under active only when they're stored", () => {
		const total = type("calories_total");
		expect(rawMetric(total, [total]).stack).toBeUndefined();
		expect(
			rawMetric(total, [total, type("calories_resting")]).stack?.entities,
		).toEqual(["calories_resting", "calories_active"]);
	});
});
