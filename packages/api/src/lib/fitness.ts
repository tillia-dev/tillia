/**
 * A fitness model over training load: how much a member has trained lately
 * (fatigue), over a longer stretch (fitness), and the difference (form). Two
 * exponentially weighted averages of daily load, nothing more: a model of the
 * numbers, not medical or training advice. Pure: no database. The loader is
 * in ./fitness-store.
 */
import { addDays } from "./cycle";

export type FitnessDay = {
	date: string;
	/** The day's sessions' training load, summed. */
	load: number;
	/** Sessions that day with no load, which the model can't count. */
	unscored: number;
	fitness: number;
	fatigue: number;
	/** Fitness minus fatigue, both of the same day. */
	form: number;
};

/** Time constants, in days. */
const FITNESS_DAYS = 42;
const FATIGUE_DAYS = 7;
/**
 * Two fitness time constants: from zero the fitness line has by then reached
 * 1 - e^-2 = 86% of a steady level, so it reads as more than the model's own
 * ramp-up.
 */
const SETTLE_DAYS = 2 * FITNESS_DAYS;

const DAY_MS = 86_400_000;

/**
 * Every day from the first scored session to `today`, rest days included.
 * Sessions after `today` are ignored; one without a load is counted as
 * unscored rather than given a guessed one.
 */
export function fitnessModel(
	sessions: { date: string; load: number | null }[],
	today: string,
): { start: string | null; settledOn: string | null; days: FitnessDay[] } {
	const byDay = new Map<string, { load: number; unscored: number }>();
	let start: string | null = null;
	for (const { date, load } of sessions) {
		if (date > today) continue;
		const day = byDay.get(date) ?? { load: 0, unscored: 0 };
		if (load === null) day.unscored += 1;
		else day.load += load;
		byDay.set(date, day);
		if (load !== null && load > 0 && (start === null || date < start))
			start = date;
	}
	if (start === null) return { start, settledOn: null, days: [] };

	const days: FitnessDay[] = [];
	const keepFitness = Math.exp(-1 / FITNESS_DAYS);
	const keepFatigue = Math.exp(-1 / FATIGUE_DAYS);
	let fitness = 0;
	let fatigue = 0;
	const count = (Date.parse(today) - Date.parse(start)) / DAY_MS + 1;
	for (let i = 0; i < count; i++) {
		const date = addDays(start, i);
		const { load, unscored } = byDay.get(date) ?? { load: 0, unscored: 0 };
		fitness = fitness * keepFitness + load * (1 - keepFitness);
		fatigue = fatigue * keepFatigue + load * (1 - keepFatigue);
		days.push({
			date,
			load,
			unscored,
			fitness,
			fatigue,
			form: fitness - fatigue,
		});
	}
	return { start, settledOn: addDays(start, SETTLE_DAYS), days };
}
