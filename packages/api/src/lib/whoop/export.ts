/**
 * A WHOOP-format data export, read into the days and nights tillia stores.
 *
 * The zip is what WHOOP's app sends from "Export my data", and what NOOP
 * writes in the same format: physiological_cycles.csv, sleeps.csv,
 * workouts.csv and journal_entries.csv, under WHOOP's English headers. Only
 * the first two are read: workouts don't fit the Garmin-shaped activities,
 * and the journal has no place yet.
 *
 * The two writers differ in ways that matter here:
 * - WHOOP writes local wall-clock times with the offset in `Cycle timezone`
 *   ("UTC-05:00", "UTCZ" for UTC). A cycle runs from one sleep onset to the
 *   next, so its recovery and strain belong to the day of its wake onset.
 * - NOOP adds a trailing `Source` column, writes every time in UTC, and puts
 *   the member's own local day in `Cycle start time` as midnight: that is
 *   the day. Its `Skin temp (celsius)` is a deviation from baseline, where
 *   WHOOP's is the reading itself.
 *
 * Neither has a sleep stage timeline: each sleep comes with its minutes per
 * stage only, so nights are stored with their totals and no stages.
 */
import { unzipSync } from "fflate";
import { StoredMessage, translator } from "../../i18n";
import type { garminKeys } from "../garmin/constants";
import type { SleepTotals } from "../garmin/types";
import type { whoopKeys } from "./constants";
import { csvRecords } from "./csv";

export type WhoopType =
	| (typeof whoopKeys)[number]
	| Extract<
			(typeof garminKeys)[number],
			| "resting_heart_rate"
			| "hrv_last_night_avg"
			| "sleep_spo2_avg"
			| "calories_total"
			| "heart_rate_max"
			| "heart_rate_avg"
			| "sleep_respiration_avg"
			| "sleep_total_hours"
			| "sleep_light_hours"
			| "sleep_deep_hours"
			| "sleep_rem_hours"
			| "sleep_awake_hours"
	  >;

/** A day's value; `date` is the member's local day, YYYY-MM-DD. */
export type WhoopReading = { date: string; type: WhoopType; value: number };

export type WhoopNight = {
	/** The day woken up, as Garmin's nights are keyed. */
	date: string;
	startGmt: Date;
	endGmt: Date;
	localOffsetMs: number;
	totals: SleepTotals;
};

export type WhoopExport = {
	/** Who wrote it: WHOOP's app, or NOOP (its `Source` column). */
	writer: "whoop" | "noop";
	readings: WhoopReading[];
	nights: WhoopNight[];
	/** Rows left out, counted by why. */
	skipped: Record<string, number>;
};

/** Refused as a whole: nothing in it is stored. */
export class WhoopExportError extends Error {
	constructor(readonly said: StoredMessage) {
		super(said.in(translator()));
	}
}

const CYCLES = "physiological_cycles.csv";
const SLEEPS = "sleeps.csv";
/** Years of daily rows are a few MB; anything past this isn't an export. */
const MAX_CSV_BYTES = 50 * 1024 * 1024;

const hours = (minutes: number) => minutes / 60;

/** Values of a cycle that aren't about its sleep. */
const CYCLE_COLUMNS: [string, WhoopType][] = [
	["Recovery score %", "recovery_score"],
	["Resting heart rate (bpm)", "resting_heart_rate"],
	// RMSSD in ms, like Garmin's overnight HRV.
	["Heart rate variability (ms)", "hrv_last_night_avg"],
	["Blood oxygen %", "sleep_spo2_avg"],
	["Day Strain", "strain"],
	// "cal" is kilocalories: the day's total burn, ~2,000 a day.
	["Energy burned (cal)", "calories_total"],
	["Max HR (bpm)", "heart_rate_max"],
	["Average HR (bpm)", "heart_rate_avg"],
];

/** In both files: a cycle carries its main sleep's figures too. */
const SLEEP_COLUMNS: [string, WhoopType, ((v: number) => number)?][] = [
	["Respiratory rate (rpm)", "sleep_respiration_avg"],
	["Asleep duration (min)", "sleep_total_hours", hours],
	["Light sleep duration (min)", "sleep_light_hours", hours],
	["Deep (SWS) duration (min)", "sleep_deep_hours", hours],
	["REM duration (min)", "sleep_rem_hours", hours],
	["Awake duration (min)", "sleep_awake_hours", hours],
	["Sleep efficiency %", "sleep_efficiency"],
];

const num = (text: string | undefined) => {
	if (!text) return undefined;
	const n = Number(text);
	return Number.isFinite(n) ? n : undefined;
};

/** "2026-10-27 03:14:04" as written: its date, and the time as if UTC. */
function wallClock(text: string | undefined) {
	const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(
		text ?? "",
	);
	if (!m) return undefined;
	const [, y, mo, d, h, mi, s] = m.map(Number) as number[];
	return {
		date: `${m[1]}-${m[2]}-${m[3]}`,
		ms: Date.UTC(y as number, (mo as number) - 1, d, h, mi, s ?? 0),
	};
}

/** "UTC-05:00", "UTC+05:30", "UTCZ" (WHOOP's UTC) as milliseconds east. */
export function offsetMs(text: string | undefined) {
	const tz = (text ?? "").trim();
	if (/^(UTC|GMT)?Z?$/i.test(tz) && tz !== "") return 0;
	const m = /^(?:UTC|GMT)?([+-])(\d{1,2}):?(\d{2})$/i.exec(tz);
	if (!m) return undefined;
	const minutes = Number(m[2]) * 60 + Number(m[3]);
	return (m[1] === "-" ? -1 : 1) * minutes * 60_000;
}

function unzip(bytes: Uint8Array) {
	try {
		return unzipSync(bytes, {
			filter: (file) => {
				const name = file.name.split("/").at(-1)?.toLowerCase();
				if (name !== CYCLES && name !== SLEEPS) return false;
				if (file.originalSize > MAX_CSV_BYTES)
					throw new WhoopExportError(
						new StoredMessage("whoop.fileTooLarge", { file: name }),
					);
				return true;
			},
		});
	} catch (e) {
		if (e instanceof WhoopExportError) throw e;
		throw new WhoopExportError(new StoredMessage("whoop.notZip"));
	}
}

function table(files: Record<string, Uint8Array>, name: string) {
	const path = Object.keys(files)
		.filter((p) => p.split("/").at(-1)?.toLowerCase() === name)
		.sort((a, b) => a.length - b.length)[0];
	if (!path) return undefined;
	const { columns, records } = csvRecords(
		new TextDecoder().decode(files[path]),
	);
	if (!columns.includes("Cycle start time"))
		throw new WhoopExportError(
			new StoredMessage("whoop.notEnglish", { file: name }),
		);
	return { columns, records, noop: columns.includes("Source") };
}

/**
 * The day a row belongs to: NOOP's stated day, or the local day woken up
 * (the cycle's end, the next onset, for a cycle without sleep; its start
 * as a last resort).
 */
function dayOf(row: Record<string, string>, noop: boolean) {
	if (noop) return wallClock(row["Cycle start time"])?.date;
	return (
		wallClock(row["Wake onset"]) ??
		wallClock(row["Cycle end time"]) ??
		wallClock(row["Cycle start time"])
	)?.date;
}

export function readWhoopExport(bytes: Uint8Array): WhoopExport {
	const files = unzip(bytes);
	const cycles = table(files, CYCLES);
	const sleeps = table(files, SLEEPS);
	if (!cycles && !sleeps)
		throw new WhoopExportError(
			new StoredMessage("whoop.notExport", { cycles: CYCLES, sleeps: SLEEPS }),
		);

	const skipped: Record<string, number> = {};
	const skip = (reason: string) => {
		skipped[reason] = (skipped[reason] ?? 0) + 1;
	};
	const values = new Map<string, WhoopReading>();
	const put = (date: string, type: WhoopType, value: number | undefined) => {
		const key = `${date} ${type}`;
		if (value === undefined || values.has(key)) return false;
		values.set(key, { date, type, value });
		return true;
	};

	if (cycles) {
		const skinColumn = cycles.columns.find((c) => /^skin temp/i.test(c));
		const fahrenheit = skinColumn ? /\(f/i.test(skinColumn) : false;
		const days = new Set<string>();
		for (const row of cycles.records) {
			const date = dayOf(row, cycles.noop);
			if (!date) {
				skip("cycle without a readable date");
				continue;
			}
			if (days.has(date)) {
				skip("another cycle already covers that day");
				continue;
			}
			days.add(date);
			let any = false;
			for (const [column, type] of CYCLE_COLUMNS)
				any = put(date, type, num(row[column])) || any;
			for (const [column, type, convert] of SLEEP_COLUMNS) {
				const v = num(row[column]);
				any = put(date, type, v === undefined ? v : (convert?.(v) ?? v)) || any;
			}
			const skin = skinColumn ? num(row[skinColumn]) : undefined;
			if (skin !== undefined)
				any = cycles.noop
					? put(date, "skin_temp_deviation", skin) || any
					: put(date, "skin_temp", fahrenheit ? ((skin - 32) * 5) / 9 : skin) ||
						any;
			if (!any) skip("cycle without values (not yet scored)");
		}
	}

	const nights = new Map<
		string,
		WhoopNight & { row: Record<string, string> }
	>();
	if (sleeps) {
		for (const row of sleeps.records) {
			if (row.Nap?.toLowerCase() === "true") {
				skip("nap (only main sleeps are nights)");
				continue;
			}
			const tz = offsetMs(row["Cycle timezone"]);
			const onset = wallClock(row["Sleep onset"]);
			const wake = wallClock(row["Wake onset"]);
			const date = dayOf(row, sleeps.noop);
			if (tz === undefined || !onset || !wake || !date) {
				skip("sleep without readable times");
				continue;
			}
			const start = onset.ms - tz;
			const end = wake.ms - tz;
			if (end <= start) {
				skip("sleep ending before it starts");
				continue;
			}
			const minutes = (column: string) => num(row[column]) ?? 0;
			const totals: SleepTotals = {
				light: minutes("Light sleep duration (min)") * 60,
				deep: minutes("Deep (SWS) duration (min)") * 60,
				rem: minutes("REM duration (min)") * 60,
				awake: minutes("Awake duration (min)") * 60,
			};
			if (!totals.light && !totals.deep && !totals.rem) {
				skip("sleep without stage durations");
				continue;
			}
			const kept = nights.get(date);
			if (
				kept &&
				kept.endGmt.getTime() - kept.startGmt.getTime() >= end - start
			) {
				skip("shorter of two sleeps on one day");
				continue;
			}
			if (kept) skip("shorter of two sleeps on one day");
			nights.set(date, {
				date,
				startGmt: new Date(start),
				endGmt: new Date(end),
				// NOOP's times are UTC and say nothing of where the sleeper was:
				// the server's zone is the best guess, as it is for the day keys.
				localOffsetMs: sleeps.noop
					? -new Date(end).getTimezoneOffset() * 60_000
					: tz,
				totals,
				row,
			});
		}
		// A day's figures from its cycle win; a night's fill what it lacked.
		for (const { date, row } of nights.values())
			for (const [column, type, convert] of SLEEP_COLUMNS) {
				const v = num(row[column]);
				put(date, type, v === undefined ? v : (convert?.(v) ?? v));
			}
	}

	return {
		writer: cycles?.noop || sleeps?.noop ? "noop" : "whoop",
		readings: [...values.values()],
		nights: [...nights.values()].map(({ row: _, ...night }) => night),
		skipped,
	};
}
