/**
 * Nights before Garmin's API window come only from the watch's own files in
 * the account export. A misread there would put wrong stages into history
 * that can no longer be re-fetched: deep sleep labelled light, every stretch
 * shifted by one, or heart rate placed hours away from the night it belongs to.
 */
import { describe, expect, test } from "bun:test";
import {
	heartRates,
	nightFromExport,
	resolveTimestamp16,
} from "../src/lib/garmin/export";
import { decodeFit, FIT_EPOCH_S } from "../src/lib/garmin/fit";

type Field = { num: number; size: 1 | 2 | 4; baseType: number };
type Chunk =
	| { define: number; global: number; fields: Field[] }
	| { local: number; values: number[]; compressedOffset?: number };

/** A little-endian FIT file of the given definitions and data messages. */
function fitFile(chunks: Chunk[]) {
	const bytes: number[] = [];
	const defs = new Map<number, Field[]>();
	for (const c of chunks) {
		if ("define" in c) {
			defs.set(c.define, c.fields);
			bytes.push(0x40 | c.define, 0, 0, c.global & 0xff, c.global >> 8);
			bytes.push(c.fields.length);
			for (const f of c.fields) bytes.push(f.num, f.size, f.baseType);
			continue;
		}
		bytes.push(
			c.compressedOffset === undefined
				? c.local
				: 0x80 | (c.local << 5) | c.compressedOffset,
		);
		(defs.get(c.local) ?? []).forEach((f, i) => {
			const v = c.values[i] as number;
			for (let b = 0; b < f.size; b++) bytes.push((v >>> (8 * b)) & 0xff);
		});
	}
	const header = [14, 0x20, 0, 0, ...u32(bytes.length), 46, 70, 73, 84, 0, 0];
	return new Uint8Array([...header, ...bytes, 0, 0]);
}
const u32 = (v: number) => [
	v & 0xff,
	(v >> 8) & 0xff,
	(v >> 16) & 0xff,
	v >>> 24,
];

describe("decodeFit", () => {
	test("reads fields as numbers, drops 'no value', and times compressed headers across a rollover", () => {
		const ts = 1_100_000_030; // low 5 bits: 30
		const level: Field = { num: 0, size: 1, baseType: 0 };
		// Compressed messages carry no field 253: their header gives the time.
		const file = fitFile([
			{
				define: 0,
				global: 275,
				fields: [{ num: 253, size: 4, baseType: 0x86 }, level],
			},
			{ define: 1, global: 275, fields: [level] },
			{ local: 0, values: [ts, 3] },
			{ local: 1, values: [0xff], compressedOffset: 2 }, // 2 < 30: next 32 s block
		]);
		const [first, second] = decodeFit(file);
		expect(first).toEqual({
			global: 275,
			fields: { 253: ts, 0: 3 },
			timestamp: ts + FIT_EPOCH_S,
		});
		expect(second?.fields).toEqual({});
		expect(second?.timestamp).toBe(1_100_000_034 + FIT_EPOCH_S);
	});

	test("refuses a file that isn't FIT", () => {
		expect(() => decodeFit(new Uint8Array(14))).toThrow("Not a FIT file");
	});
});

describe("heart rate from monitoring files", () => {
	test("a 16-bit timestamp past its rollover still lands just after the last full time", () => {
		const last = FIT_EPOCH_S + 0x1234_fff0;
		expect(resolveTimestamp16(last, 0x0010)).toBe(last + 0x20);
	});

	test("each sample is timed from the last full timestamp before it", () => {
		const base = FIT_EPOCH_S + 0x0002_0000;
		const samples = heartRates([
			{ global: 55, fields: { 253: 0x0002_0000 }, timestamp: base },
			{ global: 55, fields: { 26: 60, 27: 52 } },
			{ global: 55, fields: { 26: 120, 27: 0 } }, // no reading
			{ global: 55, fields: { 26: 180, 27: 49 } },
		]);
		expect(samples).toEqual([
			{ time: base + 60, bpm: 52 },
			{ time: base + 180, bpm: 49 },
		]);
	});
});

describe("nightFromExport", () => {
	// 2026-12-10's first stretches, as the API and the sleep file each give them.
	const summary = {
		calendarDate: "2026-12-10",
		sleepStartTimestampGMT: "2026-12-09T21:40:15.0",
		sleepEndTimestampGMT: "2026-12-09T23:00:15.0",
		sleepScores: { overallScore: 84 },
	};
	const t = (hhmm: string) => Date.parse(`2026-12-09T${hhmm}:15Z`) / 1000;

	test("a level closes its stretch, so the first opens at the night's start", () => {
		const night = nightFromExport(
			summary,
			[
				{ time: t("21:47"), level: 2 },
				{ time: t("22:39"), level: 3 },
				{ time: t("22:52"), level: 2 },
				{ time: t("23:05"), level: 4 }, // runs past the end: cut there
			],
			[],
			3_600_000,
		);
		expect(night?.stages).toEqual([
			{ start: t("21:40") * 1000, end: t("21:47") * 1000, stage: "light" },
			{ start: t("21:47") * 1000, end: t("22:39") * 1000, stage: "deep" },
			{ start: t("22:39") * 1000, end: t("22:52") * 1000, stage: "light" },
			{ start: t("22:52") * 1000, end: t("23:00") * 1000, stage: "rem" },
		]);
		expect(night).toMatchObject({
			score: 84,
			quality: "GOOD",
			localOffsetMs: 3_600_000,
		});
	});

	test("an unmeasurable stretch is a gap, not a stage", () => {
		const night = nightFromExport(
			summary,
			[
				{ time: t("22:00"), level: 0 },
				{ time: t("22:30"), level: 1 },
			],
			[],
			0,
		);
		expect(night?.stages).toEqual([
			{ start: t("22:00") * 1000, end: t("22:30") * 1000, stage: "awake" },
		]);
	});

	test("takes only the heart rate inside the night", () => {
		const night = nightFromExport(
			summary,
			[{ time: t("22:00"), level: 2 }],
			[
				{ time: t("21:30"), bpm: 70 },
				{ time: t("22:10"), bpm: 50 },
				{ time: t("23:30"), bpm: 65 },
			],
			0,
		);
		expect(night?.heartRate).toEqual([{ time: t("22:10") * 1000, bpm: 50 }]);
	});

	test("a night without stages isn't a night", () => {
		expect(nightFromExport(summary, [], [], 0)).toBeNull();
	});
});
