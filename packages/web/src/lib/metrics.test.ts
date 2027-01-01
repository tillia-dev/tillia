/**
 * All data's cards for what a WHOOP export brings: each new type in an area
 * of its own kind rather than lumped into Other, and calories drawn as one
 * total when there's no Garmin split to stack (empty parts drew nothing).
 */
import { describe, expect, test } from "bun:test";
import type { DataType } from "@/api/trends.query";
import { setLocale } from "@/i18n";
import { dataAreas, metrics, rawMetric } from "./metrics";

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

// The tables are built before the language is known, and a sync can store a
// type the catalogue has never heard of.
test("names follow the language; an unknown type keeps its own", async () => {
	Object.assign(globalThis, { document: { documentElement: {} } });
	await setLocale("fr");
	try {
		expect(metrics["body-composition"].label).toBe("Poids");
		expect(rawMetric(type("steps", "steps"))).toMatchObject({
			title: "Pas",
			unit: "pas",
		});
		expect(rawMetric(type("new_type")).title).toBe("new_type");
	} finally {
		await setLocale("en");
	}
});
