/**
 * Menstrual cycle tracking: the days a member logs (temperature, flow, mucus,
 * LH test) and what follows from them, computed here rather than guessed:
 * where each cycle starts, when ovulation happened (the best of an LH test,
 * the temperature shift and a resting-heart-rate shift, with how sure we are),
 * and when the next period and fertile window are likely.
 *
 * An estimate from the member's own history, not contraception: the UI and
 * the MCP tools say so.
 */
import type { DayFeatures } from "./features";

export const flows = ["none", "spotting", "light", "medium", "heavy"] as const;
export const mucusKinds = [
	"dry",
	"sticky",
	"creamy",
	"watery",
	"eggwhite",
] as const;
export const lhResults = ["negative", "positive"] as const;

export type CycleDay = {
	date: string;
	temperatureC: number | null;
	flow: (typeof flows)[number] | null;
	mucus: (typeof mucusKinds)[number] | null;
	lhTest: (typeof lhResults)[number] | null;
	notes: string | null;
};

/** Fields to set on a day; null clears one, a missing or undefined key leaves it. */
export type CycleDayInput = {
	[K in keyof Omit<CycleDay, "date">]?: CycleDay[K] | undefined;
};

export type Cycle = {
	start: string;
	/** The day before the next cycle starts; null for the current cycle. */
	end: string | null;
	/** Days, start to the next start; null for the current cycle. */
	length: number | null;
	periodDays: number;
	/** The best confirmed estimate (see `ovulationSource`); null when none. */
	ovulation: string | null;
	/** What `ovulation` rests on, in priority order: LH, then temperature, then resting heart rate. */
	ovulationSource: OvulationSource | null;
	/** The days it could plausibly be, from the source's own margin; null with no ovulation. */
	ovulationWindow: { start: string; end: string } | null;
	/**
	 * Other signals within 2 days of `ovulation`: "lh", "temperature",
	 * "heart_rate", "mucus" (peak day), and "hrv" when the heart-rate shift is
	 * corroborated by HRV.
	 */
	agreeing: string[];
	/** The highest of the 6 temperatures before the shift. */
	coverlineC: number | null;
	/**
	 * How far this cycle's nightly resting heart rate stepped up after
	 * ovulation (bpm), whatever `ovulationSource` is; null when no step was
	 * measured. The illness flag subtracts it on luteal nights.
	 */
	restingHrShiftBpm: number | null;
};

export type OvulationSource = "lh" | "temperature" | "heart_rate";

export type CycleSummary = {
	cycles: Cycle[];
	/** From the last 6 complete cycles; 28 with none yet. */
	averageLength: number;
	/** Days after ovulation before the next period, from confirmed cycles; 14 with none yet. */
	averageLuteal: number;
	current: {
		start: string;
		day: number;
		ovulation: string | null;
		ovulationSource: OvulationSource | null;
		ovulationWindow: { start: string; end: string } | null;
		agreeing: string[];
		predictedOvulation: string;
		fertileWindow: { start: string; end: string };
		nextPeriod: string;
	} | null;
};

const DEFAULT_LENGTH = 28;
const DEFAULT_LUTEAL = 14;
/** Bleeding this soon after the last bleeding day is the same period. */
const SAME_PERIOD_GAP = 7;
/** 3-over-6: the third high temperature clears the coverline by this much. */
const SHIFT_C = 0.2;

/** Margins around an ovulation date, by what it rests on (days either side). */
const LH_MARGIN = 1;
const TEMPERATURE_MARGIN = 1;
const HEART_RATE_MARGIN = 2;
/** Wider when HRV doesn't back the heart-rate shift up. */
const HEART_RATE_UNCORROBORATED_MARGIN = 3;
/** Another signal this close to the chosen date "agrees". */
const AGREE_DAYS = 2;

/** Resting heart rate: a night this far above the earlier mean (bpm) is a shift. */
const RHR_SHIFT_BPM = 1.0;
/**
 * ...and at least this many times the nights' own scatter around the two
 * levels (residual SD): a step buried in noise is chance, not a signal.
 */
const RHR_SHIFT_SD = 2;
/** Nights with data needed before the step, and after it (after it, in a complete cycle). */
const MIN_EARLY_NIGHTS = 5;
const MIN_LATE_NIGHTS = 5;
/** The current cycle may claim a shift on fewer high nights, but not fewer than this. */
const MIN_LATE_NIGHTS_CURRENT = 4;
/** The first high night is on cycle day 8 or later (menstruation isn't a baseline). */
const EARLIEST_SHIFT_DAY = 8;
/** HRV needs this many nights on each side to corroborate. */
const MIN_HRV_NIGHTS = 3;

const DAY = 86_400_000;
const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const toDate = (time: number) => new Date(time).toISOString().slice(0, 10);
export const addDays = (date: string, n: number) =>
	toDate(toTime(date) + n * DAY);
export const daysBetween = (from: string, to: string) =>
	Math.round((toTime(to) - toTime(from)) / DAY);

const isPeriod = (d: CycleDay) =>
	d.flow === "light" || d.flow === "medium" || d.flow === "heavy";

const mean = (xs: number[]) =>
	Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);

/**
 * The 3-over-6 rule: the first three temperatures in a row above the highest
 * of the six before them, the third at least 0.2 °C above it. Ovulation is
 * the day before the first of the three.
 */
export function temperatureShift(
	days: CycleDay[],
): { ovulation: string; coverlineC: number } | null {
	const temps = days.filter(
		(d): d is CycleDay & { temperatureC: number } => d.temperatureC !== null,
	);
	for (let i = 6; i + 2 < temps.length; i++) {
		const coverline = Math.max(
			...temps.slice(i - 6, i).map((d) => d.temperatureC),
		);
		const [a, b, c] = temps.slice(i, i + 3) as [
			(typeof temps)[number],
			(typeof temps)[number],
			(typeof temps)[number],
		];
		if (
			a.temperatureC > coverline &&
			b.temperatureC > coverline &&
			c.temperatureC >= coverline + SHIFT_C - 1e-9
		)
			return { ovulation: addDays(a.date, -1), coverlineC: coverline };
	}
	return null;
}

export type Night = {
	date: string;
	restingHr: number | null;
	hrv: number | null;
};

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * A step up in nightly resting heart rate within one cycle: the progesterone
 * rise. Fits two flat segments to the raw nights (the 28-day baseline
 * straddles both phases, so it can't be used here), picks the split with the
 * least squared error, and accepts it only when the later mean is at least
 * RHR_SHIFT_BPM higher. Ovulation is the day before the first high night.
 * HRV usually falls over the same split; when it does, the shift is
 * corroborated. `complete` is false for the current cycle, which may claim a
 * shift after fewer high nights.
 */
export function heartRateShift(
	cycleStart: string,
	nights: Night[],
	complete: boolean,
): {
	ovulation: string;
	firstHigh: string;
	deltaBpm: number;
	hrvCorroborated: boolean;
} | null {
	const pts = nights.filter(
		(n): n is Night & { restingHr: number } => n.restingHr !== null,
	);
	const minLate = complete ? MIN_LATE_NIGHTS : MIN_LATE_NIGHTS_CURRENT;
	const sse = (xs: number[]) => {
		const m = avg(xs);
		return xs.reduce((a, x) => a + (x - m) ** 2, 0);
	};
	let best: { k: number; error: number } | null = null;
	for (let k = MIN_EARLY_NIGHTS; k + minLate <= pts.length; k++) {
		const first = pts[k] as (typeof pts)[number];
		if (daysBetween(cycleStart, first.date) + 1 < EARLIEST_SHIFT_DAY) continue;
		const error =
			sse(pts.slice(0, k).map((n) => n.restingHr)) +
			sse(pts.slice(k).map((n) => n.restingHr));
		if (!best || error < best.error) best = { k, error };
	}
	if (!best) return null;
	const early = pts.slice(0, best.k).map((n) => n.restingHr);
	const late = pts.slice(best.k).map((n) => n.restingHr);
	const deltaBpm = avg(late) - avg(early);
	if (deltaBpm < RHR_SHIFT_BPM - 1e-9) return null;
	// The current cycle's late segment can start on a low night just before a
	// short rise; its first night must itself be high, or it has fewer high
	// nights than it claims.
	if (!complete && (late[0] as number) < avg(early) + RHR_SHIFT_BPM / 2)
		return null;
	const scatter = Math.sqrt(best.error / (pts.length - 2));
	if (deltaBpm < RHR_SHIFT_SD * scatter) return null;

	const firstHigh = (pts[best.k] as (typeof pts)[number]).date;
	const hrv = (after: boolean) =>
		nights
			.filter((n) => n.hrv !== null && n.date >= firstHigh === after)
			.map((n) => n.hrv as number);
	const [hrvEarly, hrvLate] = [hrv(false), hrv(true)];
	const hrvCorroborated =
		hrvEarly.length >= MIN_HRV_NIGHTS &&
		hrvLate.length >= MIN_HRV_NIGHTS &&
		avg(hrvLate) < avg(hrvEarly);
	return {
		ovulation: addDays(firstHigh, -1),
		firstHigh,
		deltaBpm,
		hrvCorroborated,
	};
}

/**
 * The best ovulation estimate for one cycle's days: LH, then temperature,
 * then heart rate, each with its own margin. Peak-day mucus (the last
 * egg-white day) never sets the date, but is listed when it agrees.
 */
function fuseOvulation(
	inCycle: CycleDay[],
	start: string,
	nights: Night[],
	complete: boolean,
): Pick<
	Cycle,
	"ovulation" | "ovulationSource" | "ovulationWindow" | "agreeing"
> & {
	coverlineC: number | null;
	restingHrShiftBpm: number | null;
} {
	const shift = temperatureShift(inCycle);
	const lh = inCycle.find((d) => d.lhTest === "positive");
	const hr = heartRateShift(start, nights, complete);
	const candidates: Record<OvulationSource, string | null> = {
		lh: lh ? addDays(lh.date, 1) : null,
		temperature: shift?.ovulation ?? null,
		heart_rate: hr?.ovulation ?? null,
	};
	const source = (["lh", "temperature", "heart_rate"] as const).find(
		(s) => candidates[s],
	);
	const coverlineC = shift?.coverlineC ?? null;
	const restingHrShiftBpm = hr?.deltaBpm ?? null;
	if (!source)
		return {
			ovulation: null,
			ovulationSource: null,
			ovulationWindow: null,
			agreeing: [],
			coverlineC,
			restingHrShiftBpm,
		};
	const ovulation = candidates[source] as string;
	const margin =
		source === "lh"
			? LH_MARGIN
			: source === "temperature"
				? TEMPERATURE_MARGIN
				: hr?.hrvCorroborated
					? HEART_RATE_MARGIN
					: HEART_RATE_UNCORROBORATED_MARGIN;
	const near = (date: string | null | undefined) =>
		!!date && Math.abs(daysBetween(ovulation, date)) <= AGREE_DAYS;
	const peak = inCycle.filter((d) => d.mucus === "eggwhite").at(-1)?.date;
	const agreeing: string[] = [
		...(["lh", "temperature", "heart_rate"] as const).filter(
			(s) => s !== source && near(candidates[s]),
		),
		...(near(peak) ? ["mucus"] : []),
		...(source === "heart_rate" && hr?.hrvCorroborated ? ["hrv"] : []),
	];
	return {
		ovulation,
		ovulationSource: source,
		ovulationWindow: {
			start: addDays(ovulation, -margin),
			end: addDays(ovulation, margin),
		},
		agreeing,
		coverlineC,
		restingHrShiftBpm,
	};
}

/**
 * Every cycle in the logged days (sorted or not) and the predictions.
 * `features` (the member's overnight metrics, see ./features) is optional:
 * without it only logged signals are used, as before.
 */
export function analyse(
	input: CycleDay[],
	today: string,
	features: DayFeatures[] = [],
): CycleSummary {
	const days = [...input].sort((a, b) => a.date.localeCompare(b.date));

	// A cycle starts on bleeding (not spotting) after a week without any.
	const starts: string[] = [];
	let lastBleed: string | null = null;
	for (const d of days) {
		if (!isPeriod(d)) continue;
		if (!lastBleed || daysBetween(lastBleed, d.date) > SAME_PERIOD_GAP)
			starts.push(d.date);
		lastBleed = d.date;
	}

	const cycles: Cycle[] = starts.map((start, i) => {
		const next = starts[i + 1] ?? null;
		const inCycle = days.filter(
			(d) => d.date >= start && (!next || d.date < next),
		);
		// The period: bleeding days from the start, a one-day gap allowed.
		let periodEnd = start;
		for (const d of inCycle)
			if (isPeriod(d) && daysBetween(periodEnd, d.date) <= 2)
				periodEnd = d.date;
		const nights: Night[] = features
			.filter(
				(f) => f.date >= start && f.date <= (next ? addDays(next, -1) : today),
			)
			.map((f) => ({
				date: f.date,
				restingHr: f.resting_heart_rate.value,
				hrv: f.hrv_last_night_avg.value,
			}));
		const { coverlineC, restingHrShiftBpm, ...fused } = fuseOvulation(
			inCycle,
			start,
			nights,
			next !== null,
		);
		return {
			start,
			end: next ? addDays(next, -1) : null,
			length: next ? daysBetween(start, next) : null,
			periodDays: daysBetween(start, periodEnd) + 1,
			...fused,
			coverlineC,
			restingHrShiftBpm,
		};
	});

	const complete = cycles.filter((c) => c.length !== null);
	const lengths = complete.slice(-6).map((c) => c.length as number);
	const luteals = complete
		.filter((c) => c.ovulation)
		.slice(-6)
		.map((c) => daysBetween(c.ovulation as string, c.end as string));
	const averageLength = lengths.length ? mean(lengths) : DEFAULT_LENGTH;
	const averageLuteal = luteals.length ? mean(luteals) : DEFAULT_LUTEAL;

	const last = cycles.at(-1);
	let current: CycleSummary["current"] = null;
	if (last && !last.end) {
		// A confirmed ovulation beats the average for the rest of this cycle.
		const nextPeriod = last.ovulation
			? addDays(last.ovulation, averageLuteal + 1)
			: addDays(last.start, averageLength);
		const predictedOvulation =
			last.ovulation ?? addDays(nextPeriod, -averageLuteal - 1);
		current = {
			start: last.start,
			day: daysBetween(last.start, today) + 1,
			ovulation: last.ovulation,
			ovulationSource: last.ovulationSource,
			ovulationWindow: last.ovulationWindow,
			agreeing: last.agreeing,
			predictedOvulation,
			// Sperm live ~5 days, the egg ~1.
			fertileWindow: {
				start: addDays(predictedOvulation, -5),
				end: addDays(predictedOvulation, 1),
			},
			nextPeriod,
		};
	}

	return { cycles, averageLength, averageLuteal, current };
}
