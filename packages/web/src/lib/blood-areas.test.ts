import { describe, expect, test } from "bun:test";
import type { Marker } from "@/api/labs.query";
import { BLOOD_AREAS, bloodAreas } from "./blood-areas";

const today = new Date("2026-12-01");
const m = (
	key: string,
	flag: "low" | "high" | "normal" | null = "normal",
	collectedAt = "2026-11-03",
): Marker =>
	({
		key,
		name: key,
		unit: "u",
		refLow: 1,
		refHigh: 5,
		latest: { value: 3, collectedAt, flag, documentId: "d" },
		previous: null,
		count: 1,
		points: [],
	}) as Marker;

const area = (markers: Marker[], key: string) =>
	bloodAreas(markers, today).find((a) => a.key === key);

describe("blood areas", () => {
	test("no marker is counted in two areas", () => {
		const all = BLOOD_AREAS.flatMap((a) => [...a.markers]);
		expect(new Set(all).size).toBe(all.length);
	});

	test("one result outside the range takes exactly one off the count and turns the area amber", () => {
		const heart = area(
			[m("ldl-cholesterol", "high"), m("hdl-cholesterol"), m("triglycerides")],
			"heart",
		);
		expect(heart).toMatchObject({ inRange: 2, ranged: 3, tone: "warn" });
		expect(heart?.markers[0]?.key).toBe("ldl-cholesterol");
	});

	test("a result older than ~18 months isn't counted, so an old good result can't vouch for today", () => {
		const liver = area([m("alt", "normal", "2024-01-10"), m("ast")], "liver");
		expect(liver).toMatchObject({ inRange: 1, ranged: 1 });
		expect(liver?.stale.map((x) => x.key)).toEqual(["alt"]);
	});

	test("a result without a lab range is shown but not counted as in range", () => {
		expect(area([m("fib4", null)], "liver")).toMatchObject({
			inRange: 0,
			ranged: 0,
			tone: "none",
		});
	});

	test("areas never tested, and markers in no area, are left out", () => {
		const keys = bloodAreas([m("crp"), m("my-own-marker")], today).map(
			(a) => a.key,
		);
		expect(keys).toEqual(["inflammation"]);
	});
});
