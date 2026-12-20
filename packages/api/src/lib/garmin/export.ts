/**
 * Sleep nights rebuilt from Garmin's account export, for the nights Garmin's
 * API no longer details (it keeps stages and the overnight heart rate only
 * for the last few months). The export keeps them in the watch's own files:
 * sleep stages in each night's sleep FIT file, heart rate and the local time
 * offset in the all-day monitoring files, and the night's window and score in
 * DI-Connect-Wellness/*sleepData.json.
 */

import { FIT_EPOCH_S, type FitMessage } from "./fit";
import type { SleepHeartRate, SleepStage } from "./types";

/** file_id.type */
export const FIT_FILE = { monitoring: 32, sleep: 49 } as const;

const MSG = {
	fileId: 0,
	monitoring: 55,
	monitoringInfo: 103,
	sleepLevel: 275,
} as const;

/**
 * sleep_level.sleep_level. Checked against a night the API still details:
 * the same segments, with 0 (unmeasurable) the only value it has no stage for.
 */
const STAGE: Record<number, SleepStage["stage"]> = {
	1: "awake",
	2: "light",
	3: "deep",
	4: "rem",
};

/** Unix seconds; `level` is the stage of the stretch that ends at `time`. */
export type SleepLevel = { time: number; level: number };
export type HeartRateSample = { time: number; bpm: number };
export type LocalOffset = { time: number; offsetMs: number };

export function fileType(messages: FitMessage[]) {
	return messages.find((m) => m.global === MSG.fileId)?.fields[0];
}

export function sleepLevels(messages: FitMessage[]): SleepLevel[] {
	return messages.flatMap((m) =>
		m.global === MSG.sleepLevel &&
		m.timestamp !== undefined &&
		m.fields[0] !== undefined
			? [{ time: m.timestamp, level: m.fields[0] }]
			: [],
	);
}

/**
 * A 16-bit timestamp is the low bits of a time just after the last full one;
 * resolved in FIT seconds, where the bits line up.
 */
export function resolveTimestamp16(lastUnix: number, ts16: number) {
	const last = lastUnix - FIT_EPOCH_S;
	return last + ((ts16 - (last & 0xffff)) & 0xffff) + FIT_EPOCH_S;
}

/** monitoring.heart_rate (27), timed by its timestamp_16 (26). */
export function heartRates(messages: FitMessage[]): HeartRateSample[] {
	const samples: HeartRateSample[] = [];
	let last: number | undefined;
	for (const m of messages) {
		if (m.timestamp !== undefined) last = m.timestamp;
		const bpm = m.fields[27];
		const ts16 = m.fields[26];
		if (m.global !== MSG.monitoring || bpm === undefined || !bpm) continue;
		const time =
			ts16 !== undefined && last !== undefined
				? resolveTimestamp16(last, ts16)
				: m.timestamp;
		if (time !== undefined) samples.push({ time, bpm });
	}
	return samples;
}

/** monitoring_info: its local_timestamp (0) against its timestamp. */
export function localOffsets(messages: FitMessage[]): LocalOffset[] {
	return messages.flatMap((m) => {
		const local = m.fields[0];
		if (m.global !== MSG.monitoringInfo || m.timestamp === undefined) return [];
		if (local === undefined) return [];
		return [
			{
				time: m.timestamp,
				offsetMs: (local + FIT_EPOCH_S - m.timestamp) * 1000,
			},
		];
	});
}

/** One night of DI-Connect-Wellness/*sleepData.json, as far as it's used. */
export type SleepSummary = {
	calendarDate?: string;
	sleepStartTimestampGMT?: string;
	sleepEndTimestampGMT?: string;
	sleepScores?: { overallScore?: number };
};

/** Garmin's bands for the overall score. */
function quality(score: number) {
	if (score >= 90) return "EXCELLENT";
	if (score >= 80) return "GOOD";
	if (score >= 60) return "FAIR";
	return "POOR";
}

/** "2024-07-09T19:01:33.0" is GMT without a zone. */
const gmt = (text: string) => Date.parse(`${text}Z`);

/**
 * A night as tillia stores it, or null when the export holds no stages for
 * it. `levels` and `heartRate` may cover any span: the night takes what falls
 * in its window. Each level closes a stretch, so the first stretch opens at
 * the night's start.
 */
export function nightFromExport(
	summary: SleepSummary,
	levels: SleepLevel[],
	heartRate: HeartRateSample[],
	localOffsetMs: number,
) {
	const { calendarDate, sleepStartTimestampGMT, sleepEndTimestampGMT } =
		summary;
	if (!calendarDate || !sleepStartTimestampGMT || !sleepEndTimestampGMT) {
		return null;
	}
	const start = gmt(sleepStartTimestampGMT);
	const end = gmt(sleepEndTimestampGMT);

	const stages: SleepStage[] = [];
	let from = start;
	for (const { time, level } of [...levels].sort((a, b) => a.time - b.time)) {
		const to = Math.min(time * 1000, end);
		if (to <= start || from >= end) continue;
		const stage = STAGE[level];
		if (stage && to > from) stages.push({ start: from, end: to, stage });
		from = to;
	}
	if (!stages.length) return null;

	const heart: SleepHeartRate[] = heartRate
		.filter((s) => s.time * 1000 >= start && s.time * 1000 <= end)
		.sort((a, b) => a.time - b.time)
		.map((s) => ({ time: s.time * 1000, bpm: s.bpm }));

	const score = summary.sleepScores?.overallScore ?? null;
	return {
		date: calendarDate,
		startGmt: new Date(start),
		endGmt: new Date(end),
		localOffsetMs,
		score,
		quality: score === null ? null : quality(score),
		stages,
		heartRate: heart.length ? heart : null,
	};
}

/** The offset in force at `time` (unix seconds): the latest one before it. */
export function offsetAt(offsets: LocalOffset[], time: number) {
	let found: number | undefined;
	for (const o of offsets) {
		if (o.time > time) break;
		found = o.offsetMs;
	}
	return found;
}
