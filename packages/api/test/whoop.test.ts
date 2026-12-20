/**
 * Reading a WHOOP-format export. What the charts and the agent say about a
 * day rests on it landing on the day the member woke up, in their own zone;
 * on WHOOP's and NOOP's exports both being understood despite writing
 * times differently; and on anything else being refused rather than half
 * read.
 */
import { describe, expect, test } from "bun:test";
import { strToU8, zipSync } from "fflate";
import { parseCsv } from "../src/lib/whoop/csv";
import {
	offsetMs,
	readWhoopExport,
	WhoopExportError,
} from "../src/lib/whoop/export";
import { noopZip, whoopFiles, whoopZip, zip } from "./whoop-fixture";

const value = (
	data: ReturnType<typeof readWhoopExport>,
	date: string,
	type: string,
) => data.readings.find((r) => r.date === date && r.type === type)?.value;

describe("CSV", () => {
	test("a BOM, CRLF, quoted commas, doubled quotes and line breaks in a field", () => {
		expect(
			parseCsv('﻿a,b,c\r\n1,"x, y","say ""hi""\nthere"\r\n\r\n2,,3'),
		).toEqual([
			["a", "b", "c"],
			["1", "x, y", 'say "hi"\nthere'],
			["2", "", "3"],
		]);
	});
});

describe("WHOOP's own export", () => {
	const data = readWhoopExport(whoopZip());

	test("a cycle's scores land on the day woken up, not the evening it began", () => {
		// The current cycle began 2026-11-03 at 23:40 and woke on the 4th.
		expect(value(data, "2026-11-04", "recovery_score")).toBe(66);
		expect(value(data, "2026-11-03", "recovery_score")).toBe(34);
		// Abroad (UTC-05:00): still the local day woken up there.
		expect(value(data, "2026-11-02", "recovery_score")).toBe(81);
		expect(value(data, "2026-11-01", "recovery_score")).toBeUndefined();
	});

	test("each column under the type and unit tillia charts it in", () => {
		const day = "2026-11-03";
		expect(value(data, day, "resting_heart_rate")).toBe(58);
		expect(value(data, day, "hrv_last_night_avg")).toBe(45);
		expect(value(data, day, "skin_temp")).toBe(34.4);
		expect(value(data, day, "sleep_spo2_avg")).toBe(95.1);
		expect(value(data, day, "strain")).toBe(14.2);
		expect(value(data, day, "calories_total")).toBe(2410);
		expect(value(data, day, "heart_rate_max")).toBe(176);
		expect(value(data, day, "heart_rate_avg")).toBe(74);
		expect(value(data, day, "sleep_respiration_avg")).toBe(15.6);
		expect(value(data, day, "sleep_efficiency")).toBe(88);
		// Minutes become hours, like Garmin's sleep.
		expect(value(data, day, "sleep_total_hours")).toBeCloseTo(385 / 60);
		expect(value(data, day, "sleep_deep_hours")).toBeCloseTo(80 / 60);
		expect(value(data, day, "sleep_rem_hours")).toBeCloseTo(105 / 60);
		expect(value(data, day, "sleep_light_hours")).toBeCloseTo(200 / 60);
		expect(value(data, day, "sleep_awake_hours")).toBeCloseTo(50 / 60);
		// NOOP's deviation is a different measure: never mixed in.
		expect(value(data, day, "skin_temp_deviation")).toBeUndefined();
	});

	test("a value not yet scored is left out, not stored as zero", () => {
		expect(value(data, "2026-11-04", "strain")).toBeUndefined();
		expect(value(data, "2026-11-04", "calories_total")).toBeUndefined();
	});

	test("main sleeps become nights at their real instants, with totals and no timeline", () => {
		const night = data.nights.find((n) => n.date === "2026-11-04");
		expect(night).toEqual({
			date: "2026-11-04",
			// 23:40 and 07:10 in UTC+01:00.
			startGmt: new Date("2026-11-03T22:40:00Z"),
			endGmt: new Date("2026-11-04T06:10:00Z"),
			localOffsetMs: 3_600_000,
			totals: { light: 220 * 60, deep: 95 * 60, rem: 95 * 60, awake: 40 * 60 },
		});
		const abroad = data.nights.find((n) => n.date === "2026-11-02");
		expect(abroad?.startGmt).toEqual(new Date("2026-11-02T03:15:00Z"));
		expect(abroad?.localOffsetMs).toBe(-5 * 3_600_000);
	});

	test("a nap is not a night, and says so", () => {
		expect(data.nights.map((n) => n.date).sort()).toEqual([
			"2026-11-02",
			"2026-11-03",
			"2026-11-04",
		]);
		expect(data.nights.find((n) => n.date === "2026-11-03")?.startGmt).toEqual(
			new Date("2026-11-03T00:05:00Z"),
		);
		expect(data.skipped["nap (only main sleeps are nights)"]).toBe(1);
		expect(data.writer).toBe("whoop");
	});

	test("Fahrenheit accounts' skin temperature is stored in °C", () => {
		const f = readWhoopExport(
			zip({
				"physiological_cycles.csv": whoopFiles[
					"physiological_cycles.csv"
				].replace("Skin temp (celsius)", "Skin temp (f)"),
			}),
		);
		expect(value(f, "2026-11-03", "skin_temp")).toBeCloseTo(
			((34.4 - 32) * 5) / 9,
		);
	});
});

describe("NOOP's export", () => {
	const data = readWhoopExport(noopZip());

	test("the day is the one NOOP states, and the sleep's UTC times are instants", () => {
		expect(data.writer).toBe("noop");
		expect(value(data, "2026-11-10", "recovery_score")).toBe(72);
		const [night] = data.nights;
		expect(night?.date).toBe("2026-11-10");
		expect(night?.startGmt).toEqual(new Date("2026-11-09T22:30:00Z"));
		expect(night?.endGmt).toEqual(new Date("2026-11-10T06:05:00Z"));
	});

	test("its skin temperature is a deviation, kept apart from WHOOP's reading", () => {
		expect(value(data, "2026-11-10", "skin_temp_deviation")).toBe(-0.4);
		expect(value(data, "2026-11-10", "skin_temp")).toBeUndefined();
	});
});

describe("refused whole", () => {
	test("a zip without WHOOP's files", () => {
		const foreign = zipSync({ "photo.jpg": strToU8("not a csv") });
		expect(() => readWhoopExport(foreign)).toThrow(/No physiological_cycles/);
	});

	test("a file named like WHOOP's without its columns (a translated export)", () => {
		const translated = zip({
			"sleeps.csv": "Startzeit des Zyklus,Zeitzone des Zyklus\n1,2\n",
		});
		expect(() => readWhoopExport(translated)).toThrow(WhoopExportError);
	});

	test("something that isn't a zip at all", () => {
		expect(() => readWhoopExport(strToU8("Cycle start time\n"))).toThrow(
			/isn't a zip/,
		);
	});
});

test("WHOOP's timezone column, UTC written as UTCZ", () => {
	expect(offsetMs("UTC-05:00")).toBe(-5 * 3_600_000);
	expect(offsetMs("UTC+05:30")).toBe(5.5 * 3_600_000);
	expect(offsetMs("UTCZ")).toBe(0);
	expect(offsetMs("UTC+00:00")).toBe(0);
	expect(offsetMs("")).toBeUndefined();
	expect(offsetMs("Europe/Paris")).toBeUndefined();
});
