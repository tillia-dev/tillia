import { describe, expect, test } from "bun:test";
import { startOfMonth, startOfWeek } from "date-fns";
import { group, type Row, withGaps } from "@/lib/trend";

const day = (d: string, value: number): Row => ({
	t: new Date(`${d}T00:00`).getTime(),
	value,
});

describe("a month on the year's chart", () => {
	test("with too few days worn is left out, not drawn as a low month", () => {
		// Three days in April with the watch on: no month of 200 kcal.
		const rows = [
			day("2026-04-02", 200),
			day("2026-04-03", 180),
			day("2026-04-20", 220),
			...Array.from({ length: 20 }, (_, i) =>
				day(`2026-05-${String(i + 1).padStart(2, "0")}`, 2400),
			),
		];
		const months = group(rows, startOfMonth, 10);
		expect(months).toHaveLength(1);
		expect(months[0]?.value).toBe(2400);
	});

	test("averages its days, each part on its own", () => {
		const rows: Row[] = [
			{ ...day("2026-05-04", 2400), bottom: 2000, top: 400 },
			{ ...day("2026-05-05", 2600), bottom: 2000, top: 600 },
		];
		const [week] = group(rows, (d) => startOfWeek(d, { weekStartsOn: 1 }), 1);
		expect(week).toMatchObject({ value: 2500, bottom: 2000, top: 500 });
	});
});

describe("a line across missing nights", () => {
	const nights = (...dates: string[]) => dates.map((d) => day(d, 60));
	const breaks = (rows: Row[]) => rows.filter((r) => r.value == null).length;

	test("is joined over one or two missed nights, as Apple Health does", () => {
		expect(breaks(withGaps(nights("2026-11-24", "2026-11-26"), 2))).toBe(0);
		expect(breaks(withGaps(nights("2026-11-24", "2026-11-27"), 2))).toBe(0);
	});

	test("breaks over three or more, so a missing stretch shows as one", () => {
		expect(breaks(withGaps(nights("2026-11-24", "2026-11-28"), 2))).toBe(1);
	});
});
