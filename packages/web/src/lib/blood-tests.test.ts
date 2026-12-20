import { describe, expect, test } from "bun:test";
import { bloodTests } from "./blood-tests";

const today = new Date("2026-11-22T10:00:00Z");
type Flag = "low" | "high" | "normal" | null;
const marker = (key: string, collectedAt: string, flag: Flag = null) => ({
	key,
	latest: { value: 1, collectedAt, flag, documentId: "d" },
});
const status = (r: ReturnType<typeof bloodTests>, key: string) =>
	[...r.ageItems, ...r.panelItems].find((i) => i.key === key)?.status;

describe("bloodTests", () => {
	test("a marker never tested is due: that is what the prompt asks for", () => {
		const r = bloodTests([], null, today);
		expect(status(r, "vitamin-d")).toBe("due");
		expect(r.due.length).toBe(r.ageItems.length + r.panelItems.length);
	});

	test("an out-of-range result is rechecked after three months, a normal one after a year", () => {
		// Five months old: past three, well within a year.
		const r = bloodTests(
			[
				marker("ldl-cholesterol", "2026-06-20", "high"),
				marker("hdl-cholesterol", "2026-06-20", "normal"),
			],
			null,
			today,
		);
		expect(status(r, "ldl-cholesterol")).toBe("due");
		expect(status(r, "hdl-cholesterol")).toBe("current");
	});

	test("stable markers last two years, ferritin only nine months", () => {
		// Fourteen months old: past a year, short of two.
		const r = bloodTests(
			[marker("tsh", "2025-09-20"), marker("ferritin", "2026-01-10")],
			null,
			today,
		);
		expect(status(r, "tsh")).toBe("current");
		// Ten months: past ferritin's nine.
		expect(status(r, "ferritin")).toBe("due");
	});

	test("amber in the two months before a marker falls due, and it goes in the list to ask for", () => {
		// HbA1c is yearly; eleven months old leaves about a month.
		const r = bloodTests([marker("hba1c", "2025-12-22")], null, today);
		expect(status(r, "hba1c")).toBe("soon");
		expect(r.due.some((i) => i.key === "hba1c")).toBe(false);
		expect(r.toAsk.some((i) => i.key === "hba1c")).toBe(true);
	});

	test("a biological-age input from two markers is as old as the older one", () => {
		// Lymphocytes as a share of white cells: a recent count can't refresh an old one.
		const r = bloodTests(
			[
				marker("lymphocytes", "2026-11-01"),
				marker("white-blood-cells", "2023-10-27"),
			],
			null,
			today,
		);
		const lymph = r.ageItems.find((i) => i.key === "lymphocytes");
		expect(lymph?.date).toBe("2023-10-27");
		expect(lymph?.status).toBe("due");
	});

	test("glucose, creatinine and CRP are listed once, with the biological age", () => {
		const r = bloodTests([], null, today);
		const keys = [...r.ageItems, ...r.panelItems].map((i) => i.key);
		expect(r.panelItems.some((i) => i.key === "glucose")).toBe(false);
		expect(new Set(keys).size).toBe(keys.length);
	});

	test("asks for a fasting sample only when glucose or a lipid is to be tested", () => {
		const recent = [
			"glucose",
			"triglycerides",
			"ldl-cholesterol",
			"hdl-cholesterol",
		].map((k) => marker(k, "2026-11-01"));
		expect(bloodTests(recent, null, today).fasting).toBe(false);
		expect(bloodTests([], null, today).fasting).toBe(true);
	});
});
