import { formatNumber } from "@/i18n/format";

/** What the fitness chart works out from the API's days. */

/** The last `count` days, or all of them when there are fewer. */
export function lastDays<T>(days: T[], count: number): T[] {
	return days.slice(-count);
}

/**
 * Form with its sign: "+4", "−12" (a true minus), "0". Taken from the rounded
 * fitness and fatigue shown beside it, so the three always add up.
 */
export function formatForm(fitness: number, fatigue: number): string {
	const n = Math.round(fitness) - Math.round(fatigue);
	if (n === 0) return formatNumber(0);
	return n > 0 ? `+${formatNumber(n)}` : `\u2212${formatNumber(-n)}`;
}
