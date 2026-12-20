import { describe, expect, test } from "bun:test";
import {
	bandOf,
	bmi,
	bmiBands,
	compositionBands,
	visceralBands,
} from "./biomarkers";

const on = new Date("2026-10-08T12:00");
const man = { sex: "male" as const, birthDate: "1990-01-15" };
const woman = { sex: "female" as const, birthDate: "1990-01-15" };
const verdict = (
	kind: Parameters<typeof compositionBands>[0],
	person: Parameters<typeof compositionBands>[1],
	value: number,
	day = on,
) => {
	const bands = compositionBands(kind, person, day);
	return bands && bandOf(bands, value)?.label;
};

describe("BMI", () => {
	test("matches what Withings shows for the same weigh-in", () => {
		// 71.0 kg at 1.92 m (Withings stores metres): Withings says 19.3.
		expect(bmi(71, 1.92).toFixed(1)).toBe("19.3");
	});

	test("WHO's cut-offs: 18.5 is already healthy, 25 is already high", () => {
		expect(bandOf(bmiBands, 18.4)?.label).toBe("Low");
		expect(bandOf(bmiBands, 18.5)?.label).toBe("Healthy");
		expect(bandOf(bmiBands, 24.9)?.label).toBe("Healthy");
		expect(bandOf(bmiBands, 25)?.label).toBe("High");
	});
});

describe("Withings' normal ranges", () => {
	test("say Normal where the Withings app does, for the same weigh-in", () => {
		// A man in his 30s, as on the Withings screenshot: all four Normal.
		expect(verdict("fat", man, 9.3)).toBe("Normal");
		expect(verdict("lean", man, 90.7)).toBe("Normal");
		expect(verdict("muscle", man, 86.1)).toBe("Normal");
		expect(verdict("bone", man, 4.5)).toBe("Normal");
	});

	test("depend on sex: the same 25% fat is normal for a woman, not a man", () => {
		expect(verdict("fat", man, 25)).toBe("Above normal");
		expect(verdict("fat", woman, 25)).toBe("Normal");
		expect(verdict("bone", woman, 4.5)).toBe("Above normal");
	});

	test("depend on age at the weigh-in: muscle's range drops at 40", () => {
		// 74% muscle: below normal at 39, normal at 40.
		const end2026 = new Date("2026-12-31");
		expect(
			verdict("muscle", { sex: "male", birthDate: "1987-01-01" }, 74, end2026),
		).toBe("Below normal");
		expect(
			verdict("muscle", { sex: "male", birthDate: "1986-01-01" }, 74, end2026),
		).toBe("Normal");
	});

	test("lean mass is the complement of fat: 92% lean is 8% fat", () => {
		expect(verdict("lean", man, 92.1)).toBe("Above normal");
		expect(verdict("lean", man, 80)).toBe("Normal");
		expect(verdict("lean", man, 79.9)).toBe("Below normal");
	});

	test("above normal is only a warning for fat", () => {
		const tone = (kind: "fat" | "muscle", value: number) => {
			const bands = compositionBands(kind, man, on);
			return bands && bandOf(bands, value)?.tone;
		};
		expect(tone("fat", 30)).toBe("warn");
		expect(tone("muscle", 95)).toBe("info");
	});

	test("no verdict without both sex and birth date, or outside 20 to 79", () => {
		expect(
			compositionBands("fat", { sex: null, birthDate: "1990-01-15" }, on),
		).toBeNull();
		expect(
			compositionBands("fat", { sex: "male", birthDate: null }, on),
		).toBeNull();
		expect(
			compositionBands("fat", { sex: "male", birthDate: "2010-01-01" }, on),
		).toBeNull();
	});
});

describe("visceral fat", () => {
	test("12 is the last healthy index", () => {
		expect(bandOf(visceralBands, 12)?.label).toBe("Healthy");
		expect(bandOf(visceralBands, 13)?.label).toBe("High");
	});
});
