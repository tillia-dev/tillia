/**
 * A page is in one language: every message has its translation, taking the
 * same values, and dates and numbers follow. English stays British, as
 * members know it.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { breakable, mismatches } from "../../../api/test/catalogue";
import { browserLocale, LANGUAGES, LOCALES, setLocale, t } from ".";
import en from "./en";
import {
	formatDate,
	formatHours,
	formatNumber,
	formatShort,
	roundsToZero,
} from "./format";

const SEPTEMBER = new Date(2026, 8, 7, 7, 5);

/** The narrow and the plain no-break space, as one to read. */
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

afterAll(() => setLocale("en"));

describe("British English", () => {
	test("day before month, 24 hours, and no comma after the weekday", () => {
		expect(formatDate(SEPTEMBER, "dayMonthYear")).toBe("7 Sep 2026");
		expect(formatDate(SEPTEMBER, "weekdayDayMonth")).toBe("Mon 7 Sep");
		expect(formatDate(SEPTEMBER, "time")).toBe("07:05");
	});

	test("numbers", () => {
		expect(formatNumber(1234)).toBe("1,234");
		expect(formatNumber(7, 1)).toBe("7.0");
		expect(formatShort(7)).toBe("7");
		expect(formatHours(7.03)).toBe("7h 02m");
	});
});

describe.each(LOCALES.filter((l) => l !== "en"))("%s", (language) => {
	test("takes the same values as the English, and parses", async () => {
		const { default: messages } = await LANGUAGES[language].load();
		expect(mismatches(en, messages)).toEqual([]);
	});

	test("never breaks a line before its punctuation", async () => {
		const { default: messages } = await LANGUAGES[language].load();
		expect(breakable(messages)).toEqual([]);
	});
});

describe("French", () => {
	test("the same calls answer in French once it's active", async () => {
		const weekday = () => formatDate(SEPTEMBER, "weekdayDayMonth");
		expect(weekday()).toBe("Mon 7 Sep");
		await setLocale("fr");
		expect(weekday()).toBe("lun. 7 sept.");
		const first = new Date(2026, 11, 1, 1, 5);
		expect(formatDate(first, "dayMonthYear")).toBe("1er déc. 2026");
		expect(formatDate(first, "full")).toBe("mardi 1er décembre 2026");
		expect(formatDate(new Date(2026, 11, 21), "dayMonth")).toBe("21 déc.");
		expect(plain(formatNumber(1234.5, 1))).toBe("1 234,5");
		expect(plain(formatHours(7.03))).toBe("7 h 02");
		expect(t("common.days", { n: 0 })).toBe("0 jour");
		await setLocale("en");
		expect(t("common.days", { n: 0 })).toBe("0 days");
	});
});

describe("Portuguese", () => {
	test("is what a browser set to pt-PT opens in", () => {
		expect(browserLocale(["pt-PT", "en"])).toBe("pt");
	});

	// "sábado" runs into the next column of a list.
	test("has a short weekday, which Intl lacks for Portugal", async () => {
		const saturday = new Date(2026, 8, 5);
		await setLocale("pt");
		expect(formatDate(saturday, "weekday")).toBe("sáb.");
		expect(formatDate(saturday, "weekdayLong")).toBe("sábado");
		await setLocale("en");
	});
});

test("the browser's first language Tillia speaks, else English", () => {
	expect(browserLocale(["ja", "fr-CA", "en"])).toBe("fr");
	expect(browserLocale(["en-US", "fr"])).toBe("en");
	expect(browserLocale(["ja"])).toBe("en");
});

// A language picked twice in a hurry: the last pick wins, not the last to load.
test("the last language asked for is the one that stays", async () => {
	const slow = setLocale("fr");
	await setLocale("en");
	await slow;
	expect(t("common.cancel")).toBe(en.common.cancel);
});

test("rounding to nothing is asked of the number, not of its text", () => {
	expect(roundsToZero(0.04, 1)).toBe(true);
	expect(roundsToZero(-0.06, 1)).toBe(false);
});

test("each language is listed under its own name", () => {
	expect(Object.values(LANGUAGES).map((l) => l.name)).toEqual([
		"English",
		"Français",
		"Español",
		"Português",
		"Deutsch",
		"Italiano",
		"Nederlands",
	]);
});
