/**
 * Two early-warning flags, each a member measured against their own
 * baseline (see ./features), never a population range:
 *
 * - "illness": resting heart rate up, HRV down and breathing rate up
 *   together, on two nights running. One bad night is noise.
 * - "strain": the last week's training load well above the member's own
 *   4-week average while HRV sits under its baseline.
 *
 * Informational estimates, not medical advice: the wording never diagnoses.
 * Pure: no database. The loader is in ./flags-store.
 */
import { type Translator, translator } from "../i18n";
import { addDays, type CycleSummary } from "./cycle";
import type { DayFeatures } from "./features";

export type FlagKind = "illness" | "strain";
export type Flag = {
	kind: FlagKind;
	/** The first night of the run (illness) or of the nights under baseline (strain). */
	since: string;
	/** Which signals fired, in plain words. */
	signals: string[];
};

/** One day's training load (see ./flags-store for what it is). */
export type LoadDay = { date: string; load: number };

/** Illness: a night's signals, each against the member's own baseline. */
const RHR_RISE_BPM = 3;
/** HRV this far below its baseline, as a fraction of it. */
const HRV_DROP = 0.1;
const RESPIRATION_RISE_BRPM = 1.0;
/** Signals needed on a night, nights in a row, and how recent the run's last night must be. */
const SIGNALS_PER_NIGHT = 2;
const NIGHTS_IN_A_ROW = 2;
const RECENT_DAYS = 3;

/** Strain: acute (7 days) against chronic (28 days / 4) load. */
const ACUTE_DAYS = 7;
const CHRONIC_DAYS = 28;
const RATIO_ABOVE = 1.5;
/**
 * The three weeks before the acute one must hold this much load, in at least
 * this many of them: a first session after a break, or a longer walk on top
 * of light ones, is no spike over a training habit.
 */
const MIN_BASE_LOAD = 100;
const MIN_BASE_WEEKS = 2;
const HRV_NIGHTS = 5;
const HRV_NIGHTS_BELOW = 3;

const EPS = 1e-9;

/**
 * How much of a night's resting-heart-rate rise is the luteal phase's own.
 * A night after ovulation, up to the cycle's end (or the predicted next
 * period), is expected to run high by that cycle's measured step, else the
 * mean step of the member's other cycles, else nothing.
 */
export function lutealRise(cycle: CycleSummary | null, date: string): number {
	if (!cycle) return 0;
	const steps = cycle.cycles.flatMap((c) =>
		c.restingHrShiftBpm === null ? [] : [c.restingHrShiftBpm],
	);
	const mean = steps.length
		? steps.reduce((a, b) => a + b, 0) / steps.length
		: 0;
	for (const c of cycle.cycles) {
		if (!c.ovulation) continue;
		const end =
			c.end ??
			(cycle.current ? addDays(cycle.current.nextPeriod, -1) : c.ovulation);
		if (date > c.ovulation && date <= end) return c.restingHrShiftBpm ?? mean;
	}
	return 0;
}

const round = (x: number) => Math.round(x);

/** The signals that fired on one night, in words. */
function nightSignals(
	f: DayFeatures,
	cycle: CycleSummary | null,
	t: Translator,
): string[] {
	const out: string[] = [];
	const rhr = f.resting_heart_rate.delta;
	if (rhr !== null) {
		const rise = rhr - lutealRise(cycle, f.date);
		if (rise >= RHR_RISE_BPM - EPS)
			out.push(t("flags.restingHr", { rise: round(rise) }));
	}
	const hrv = f.hrv_last_night_avg;
	if (hrv.delta !== null && hrv.baseline) {
		const drop = -hrv.delta / hrv.baseline;
		if (drop >= HRV_DROP - EPS)
			out.push(t("flags.hrv", { drop: round(drop * 100) }));
	}
	const resp = f.sleep_respiration_avg.delta;
	if (resp !== null && resp >= RESPIRATION_RISE_BRPM - EPS)
		out.push(t("flags.breathing", { rise: resp }));
	return out;
}

function illness(
	features: DayFeatures[],
	cycle: CycleSummary | null,
	today: string,
	t: Translator,
): Flag | null {
	const hits = features
		.filter((f) => f.date <= today)
		.map((f) => ({ date: f.date, signals: nightSignals(f, cycle, t) }))
		.filter((n) => n.signals.length >= SIGNALS_PER_NIGHT);
	// Runs of consecutive dates; the latest run long enough that still counts.
	const runs: (typeof hits)[] = [];
	for (const n of hits) {
		const run = runs.at(-1);
		if (run && addDays((run.at(-1) as { date: string }).date, 1) === n.date)
			run.push(n);
		else runs.push([n]);
	}
	const run = runs.filter((r) => r.length >= NIGHTS_IN_A_ROW).at(-1);
	if (!run) return null;
	const last = run.at(-1) as (typeof run)[number];
	if (last.date < addDays(today, -(RECENT_DAYS - 1))) return null;
	return {
		kind: "illness",
		since: (run[0] as (typeof run)[number]).date,
		signals: last.signals,
	};
}

function strain(
	features: DayFeatures[],
	loads: LoadDay[],
	today: string,
	t: Translator,
): Flag | null {
	const within = (days: number) =>
		loads
			.filter((l) => l.date <= today && l.date > addDays(today, -days))
			.reduce((a, l) => a + l.load, 0);
	const chronic = within(CHRONIC_DAYS);
	// Load of each week before the acute one, newest first.
	const base = [2, 3, 4].map(
		(weeks) => within(weeks * ACUTE_DAYS) - within((weeks - 1) * ACUTE_DAYS),
	);
	if (
		chronic - within(ACUTE_DAYS) < MIN_BASE_LOAD ||
		base.filter((load) => load > EPS).length < MIN_BASE_WEEKS
	)
		return null;
	const ratio = within(ACUTE_DAYS) / (chronic / (CHRONIC_DAYS / ACUTE_DAYS));
	if (ratio <= RATIO_ABOVE) return null;
	const nights = features
		.filter((f) => f.date <= today && f.hrv_last_night_avg.delta !== null)
		.slice(-HRV_NIGHTS);
	const below = nights.filter(
		(f) => (f.hrv_last_night_avg.delta as number) < 0,
	);
	if (below.length < HRV_NIGHTS_BELOW) return null;
	return {
		kind: "strain",
		since: (below[0] as DayFeatures).date,
		signals: [
			t("flags.load", { ratio }),
			t("flags.hrvNights", {
				below: below.length,
				nights: nights.length,
			}),
		],
	};
}

/**
 * The flags active as of `today` (YYYY-MM-DD). `features` are the member's
 * nights up to today (oldest first, a fortnight is enough), `cycle` their
 * cycle analysis or null with no cycle data, `loads` their training days.
 */
export function detectFlags(input: {
	features: DayFeatures[];
	cycle: CycleSummary | null;
	loads: LoadDay[];
	today: string;
	/** The language the signals are worded in. */
	t?: Translator;
}): Flag[] {
	const { features, cycle, loads, today, t = translator() } = input;
	return [
		illness(features, cycle, today, t),
		strain(features, loads, today, t),
	].filter((f): f is Flag => f !== null);
}
