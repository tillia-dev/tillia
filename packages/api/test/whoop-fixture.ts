/**
 * WHOOP-format exports built from the documented headers, with invented
 * values: no one's real data. `whoopZip` is shaped like WHOOP's own "Export
 * my data" (newest cycle first, local times, `Cycle timezone`); `noopZip`
 * like NOOP's (UTC times, the day as midnight, a trailing `Source`).
 */
import { strToU8, zipSync } from "fflate";

const CYCLES =
	"Cycle start time,Cycle end time,Cycle timezone,Recovery score %,Resting heart rate (bpm),Heart rate variability (ms),Skin temp (celsius),Blood oxygen %,Day Strain,Energy burned (cal),Max HR (bpm),Average HR (bpm),Sleep onset,Wake onset,Sleep performance %,Respiratory rate (rpm),Asleep duration (min),In bed duration (min),Light sleep duration (min),Deep (SWS) duration (min),REM duration (min),Awake duration (min),Sleep need (min),Sleep debt (min),Sleep efficiency %,Sleep consistency %";
const SLEEPS =
	"Cycle start time,Cycle end time,Cycle timezone,Sleep onset,Wake onset,Sleep performance %,Respiratory rate (rpm),Asleep duration (min),In bed duration (min),Light sleep duration (min),Deep (SWS) duration (min),REM duration (min),Awake duration (min),Sleep need (min),Sleep debt (min),Sleep efficiency %,Sleep consistency %,Nap";
const WORKOUTS =
	"Cycle start time,Cycle end time,Cycle timezone,Workout start time,Workout end time,Duration (min),Activity name,Activity Strain,Energy burned (cal),Max HR (bpm),Average HR (bpm),HR Zone 1 %,HR Zone 2 %,HR Zone 3 %,HR Zone 4 %,HR Zone 5 %,GPS enabled";
const JOURNAL =
	"Cycle start time,Cycle end time,Cycle timezone,Question text,Answered yes,Notes";

const lines = (rows: string[]) => `${rows.join("\n")}\n`;

/**
 * Three nights in Paris and one before it in New York:
 * - woke 2026-11-04 (the cycle began 2026-11-03 at 23:40, still unscored
 *   for strain: the current cycle);
 * - woke 2026-11-03, plus an afternoon nap that day;
 * - woke 2026-11-02 in UTC-05:00, the cycle starting the evening before.
 * The sleeps file has a BOM and CRLF, and quotes a value, as a re-saved
 * file would.
 */
export const whoopFiles = {
	"physiological_cycles.csv": lines([
		CYCLES,
		"2026-11-03 23:40:00,,UTC+01:00,66,52,71,33.90,96.20,,,,,2026-11-03 23:40:00,2026-11-04 07:10:00,88,14.8,410,450,220,95,95,40,470,20,91,80",
		"2026-11-03 01:05:00,2026-11-03 23:40:00,UTC+01:00,34,58,45,34.40,95.10,14.2,2410,176,74,2026-11-03 01:05:00,2026-11-03 08:20:00,70,15.6,385,435,200,80,105,50,480,60,88,62",
		"2026-11-01 22:15:00,2026-11-03 01:05:00,UTC-05:00,81,49,88,33.50,97.00,9.8,2105,151,68,2026-11-01 22:15:00,2026-11-02 06:30:00,95,14.1,455,495,240,110,105,40,470,0,92,85",
	]),
	"sleeps.csv": `﻿${[
		SLEEPS,
		'2026-11-03 23:40:00,,UTC+01:00,2026-11-03 23:40:00,2026-11-04 07:10:00,88,"14.8",410,450,220,95,95,40,470,20,91,80,false',
		"2026-11-03 01:05:00,2026-11-03 23:40:00,UTC+01:00,2026-11-03 14:30:00,2026-11-03 15:05:00,10,15.0,30,35,20,0,10,5,480,60,86,,true",
		"2026-11-03 01:05:00,2026-11-03 23:40:00,UTC+01:00,2026-11-03 01:05:00,2026-11-03 08:20:00,70,15.6,385,435,200,80,105,50,480,60,88,62,false",
		"2026-11-01 22:15:00,2026-11-03 01:05:00,UTC-05:00,2026-11-01 22:15:00,2026-11-02 06:30:00,95,14.1,455,495,240,110,105,40,470,0,92,85,false",
	].join("\r\n")}\r\n`,
	"workouts.csv": lines([
		WORKOUTS,
		"2026-11-03 01:05:00,2026-11-03 23:40:00,UTC+01:00,2026-11-03 18:00:00,2026-11-03 18:45:00,45,Running,11.2,520.0,176,152,5,20,40,30,5,true",
	]),
	"journal_entries.csv": lines([
		JOURNAL,
		'2026-11-03 01:05:00,2026-11-03 23:40:00,UTC+01:00,Had caffeine?,true,"Two coffees, one ""late""\nand a tea"',
	]),
};

const NOOP_CYCLES =
	"Cycle start time,Cycle end time,Cycle timezone,Recovery score %,Resting heart rate (bpm),Heart rate variability (ms),Skin temp (celsius),Blood oxygen %,Day Strain,Energy burned (cal),Max HR (bpm),Average HR (bpm),Sleep onset,Wake onset,Sleep performance %,Respiratory rate (rpm),Asleep duration (min),In bed duration (min),Light sleep duration (min),Deep (SWS) duration (min),REM duration (min),Awake duration (min),Sleep efficiency %,Sleep consistency %,Sleep need (min),Sleep debt (min),Source";
const NOOP_SLEEPS =
	"Cycle start time,Sleep onset,Wake onset,Cycle timezone,Nap,Sleep performance %,Respiratory rate (rpm),Asleep duration (min),In bed duration (min),Light sleep duration (min),Deep (SWS) duration (min),REM duration (min),Awake duration (min),Sleep efficiency %,Sleep consistency %,Sleep need (min),Sleep debt (min),Source";

/** One night, woken on 2026-11-10; NOOP writes CRLF. */
export const noopFiles = {
	"physiological_cycles.csv": `${[
		NOOP_CYCLES,
		"2026-11-10 00:00:00,,UTC+00:00,72,50,64,-0.4,96,10.5,2200,,,,,,14.5,420,455,230,90,100,35,92,,,,noop (APPROXIMATE)",
	].join("\r\n")}\r\n`,
	"sleeps.csv": `${[
		NOOP_SLEEPS,
		"2026-11-10 00:00:00,2026-11-09 22:30:00,2026-11-10 06:05:00,UTC+00:00,false,,,420,455,230,90,100,35,92,,,,noop (APPROXIMATE)",
	].join("\r\n")}\r\n`,
	"workouts.csv": "Cycle start time,Source\r\n",
	"journal_entries.csv":
		"Cycle start time,Cycle timezone,Question text,Answered yes/no,Notes\r\n",
};

export function zip(files: Record<string, string>, folder = "") {
	return zipSync(
		Object.fromEntries(
			Object.entries(files).map(([name, text]) => [
				`${folder}${name}`,
				strToU8(text),
			]),
		),
	);
}

/** WHOOP's zip, its files in a dated folder as the download unpacks to. */
export const whoopZip = () => zip(whoopFiles, "my_whoop_data_2026_11_04/");
export const noopZip = () => zip(noopFiles);
