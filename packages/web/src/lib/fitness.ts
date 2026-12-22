/** What the fitness chart works out from the API's days. */

/** The last `count` days, or all of them when there are fewer. */
export function lastDays<T>(days: T[], count: number): T[] {
	return days.slice(-count);
}

export function unscoredCount(days: { unscored: number }[]): number {
	return days.reduce((sum, day) => sum + day.unscored, 0);
}

export function unscoredNote(count: number): string {
	return count === 1
		? "1 session in this period has no training load from Garmin and isn't counted."
		: `${count} sessions in this period have no training load from Garmin and aren't counted.`;
}

/**
 * Form with its sign: "+4", "−12" (a true minus), "0". Taken from the rounded
 * fitness and fatigue shown beside it, so the three always add up.
 */
export function formatForm(fitness: number, fatigue: number): string {
	const n = Math.round(fitness) - Math.round(fatigue);
	if (n === 0) return "0";
	return n > 0 ? `+${n}` : `\u2212${-n}`;
}

/**
 * Whether to say the lines are still ramping up: they are today, or some of
 * the days shown are from when they were.
 */
export function needsSettlingNote(
	today: string,
	settledOn: string,
	shown: { date: string }[],
): boolean {
	return today < settledOn || shown.some((day) => day.date < settledOn);
}
