import { describe, expect, test } from "bun:test";
import type { Marker } from "@/api/labs.query";
import { highlights } from "./blood-highlights";

const m = (
	key: string,
	value: number,
	previous: number | null,
	flag: "low" | "high" | "normal" = "normal",
): Marker =>
	({
		key,
		name: key,
		unit: "u",
		refLow: 1,
		refHigh: 5,
		latest: { value, collectedAt: "2026-11-03", flag, documentId: "d" },
		previous,
		count: 2,
		points: [],
	}) as Marker;

describe("which markers Home highlights", () => {
	test("what is outside the lab's range comes first, whatever else moved", () => {
		const list = [
			m("glucose", 5, 3),
			m("vitamin-d", 22, 30, "low"),
			m("ldl-cholesterol", 3.4, 3.1, "high"),
		];
		expect(
			highlights(list, 8)
				.map((x) => x.key)
				.slice(0, 2)
				.sort(),
		).toEqual(["ldl-cholesterol", "vitamin-d"]);
	});

	test("then what changed 10% or more, biggest move first; small drifts wait", () => {
		const list = [m("a", 11, 10), m("b", 15, 10), m("c", 10.5, 10)];
		expect(highlights(list, 8).map((x) => x.key)).toEqual(["b", "a"]);
	});

	test("a marker is never listed twice and the list never outgrows its room", () => {
		const list = [
			m("ldl-cholesterol", 9, 3, "high"),
			m("hba1c", 5, 5),
			m("glucose", 5, 5),
			m("crp", 1, 1),
		];
		const rows = highlights(list, 3);
		expect(rows).toHaveLength(3);
		expect(new Set(rows.map((r) => r.key)).size).toBe(3);
	});
});
