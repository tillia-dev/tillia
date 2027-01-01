import { afterAll, describe, expect, test } from "bun:test";
import { setLocale } from "@/i18n";
import { bandOf, bmiBands } from "./biomarkers";
import { bloodAreas } from "./blood-areas";
import { bloodTests } from "./blood-tests";
import { dayLabel, flagWords, hrvBand, statsOf, vsUsual } from "./home";
import type { Reading } from "./metrics";

const today = new Date("2026-11-22T10:00:00");
const day = (ago: number) => new Date(2026, 10, 22 - ago);
const series = (values: number[]): Reading[] =>
	values.map((value, i) => ({ date: day(values.length - 1 - i), value }));
const rhr = (values: number[]) =>
	statsOf(new Map([["resting_heart_rate", series(values)]]), today).find(
		(s) => s.key === "resting-heart-rate",
	);

describe("a reading against your own usual", () => {
	test("usual is the median of the earlier readings; the latest one is not part of it", () => {
		const s = rhr([50, 52, 54, 60]);
		expect(s?.usual).toBe(52);
		expect(s?.delta).toBe(8);
	});

	test("with fewer than three earlier readings there is no usual, so no verdict", () => {
		const s = rhr([50, 52, 60]);
		expect(s?.usual).toBeNull();
		expect(vsUsual(s as NonNullable<typeof s>)).toBeNull();
	});

	test("readings older than 30 days do not make up your usual", () => {
		const old = Array.from({ length: 5 }, (_, i) => ({
			date: day(60 + i),
			value: 90,
		}));
		const recent = series([50, 52, 54, 56]);
		const s = statsOf(
			new Map([["resting_heart_rate", [...old, ...recent]]]),
			today,
		).find((x) => x.key === "resting-heart-rate");
		expect(s?.usual).toBe(52);
	});

	test("a change that rounds to nothing reads as in line, never '+0 bpm'", () => {
		const s = rhr([52, 52, 52, 52.2]);
		expect(vsUsual(s as NonNullable<typeof s>)).toBe("In line with usual");
	});

	test("the wording carries the sign and the unit", () => {
		const s = rhr([50, 52, 54, 60]);
		expect(vsUsual(s as NonNullable<typeof s>)).toBe("+8 bpm vs usual");
	});
});

describe("HRV against the balanced range", () => {
	const hrv = (value: number) =>
		new Map<string, Reading[]>([
			["hrv_last_night_avg", series([value])],
			["hrv_balanced_low", series([55])],
			["hrv_balanced_upper", series([70])],
		]);
	test("below, within and above are told apart", () => {
		expect(hrvBand(hrv(50))?.state).toBe("below");
		expect(hrvBand(hrv(60))?.state).toBe("within");
		expect(hrvBand(hrv(75))?.state).toBe("above");
	});
	test("no range from the watch means no statement", () => {
		expect(hrvBand(new Map([["hrv_last_night_avg", series([60])]]))).toBeNull();
	});
});

test("days are today, yesterday, then day-month", () => {
	expect(dayLabel(new Date())).toBe("Today");
	expect(dayLabel(new Date(Date.now() - 86_400_000))).toBe("Yesterday");
	expect(dayLabel(new Date(2020, 0, 5))).toBe("5 Jan 2020");
});

describe("early-warning wording", () => {
	test("it suggests rest and never names an illness: it is an estimate, not a diagnosis", () => {
		for (const kind of ["illness", "strain"] as const) {
			const w = flagWords(kind);
			expect(w.advice).toStartWith("Worth ");
			expect(`${w.label} ${w.advice}`).not.toMatch(
				/\b(sick|ill|infection|disease)\b/i,
			);
		}
	});
});

// These tables are built once, as the app loads in English: a label read then
// would stay English for someone who reads French.
describe("the tables Home draws from follow the language", () => {
	// bun test has no document; the page's `lang` is all setLocale touches.
	Object.assign(globalThis, { document: { documentElement: {} } });
	afterAll(() => setLocale("en"));

	test("areas, markers, ranges and days are all in French", async () => {
		await setLocale("fr");
		const alt = {
			key: "alt",
			latest: { value: 1, collectedAt: "2026-11-01", flag: null },
		} as unknown as Parameters<typeof bloodAreas>[0][number];
		expect(bloodAreas([alt], today)[0]?.title).toBe("Foie");
		const { ageItems, panelItems } = bloodTests([], null, today);
		expect(ageItems.map((i) => i.label)).toContain("Globules blancs");
		expect(panelItems.map((i) => i.label)).toContain("Hémoglobine");
		expect(bandOf(bmiBands, 30)?.label).toBe("Élevé");
		expect(dayLabel(new Date())).toBe("Aujourd'hui");
		// "depuis" takes an article before a date, and none before "hier".
		expect(dayLabel(new Date(2020, 0, 5), true)).toBe("le 5 janv. 2020");
	});
});
