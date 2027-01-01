import { t } from "@/i18n";
import { formatShort } from "@/i18n/format";

/**
 * Blood-test results as printed on a lab report: a value, its unit and the
 * lab's own reference range, which may be two-sided (3.5–5.0), one-sided
 * (< 5, > 40) or missing. Everything here is wording and layout; the flag
 * itself is the server's (it compares value and range when the result is
 * read or edited).
 */

/** Below this the reader wasn't sure of a value: the person checks it
 *  against the scan. The server uses the same cut-off. */
export const LOW_CONFIDENCE = 0.85;

export const isLowConfidence = (confidence: number) =>
	confidence < LOW_CONFIDENCE;

export type Flag = "low" | "high" | "normal";

/**
 * Plain wording for where a value sits against the lab's range, or null when
 * there is nothing to say: no range printed means no verdict, whatever flag
 * came with it, so a value is never shown "within range" of nothing.
 * `tone` is neutral or amber, never alarm red; the wording carries the
 * meaning, so colour is never the only cue.
 */
export function flagInfo(
	flag: Flag | null,
	refLow: number | null,
	refHigh: number | null,
): { label: string; tone: "neutral" | "amber"; direction: Flag } | null {
	if (flag === null || (refLow === null && refHigh === null)) return null;
	// A side the lab didn't print can't be crossed.
	if (flag === "low" && refLow === null) return null;
	if (flag === "high" && refHigh === null) return null;
	if (flag === "low")
		return { label: t("records.range.below"), tone: "amber", direction: "low" };
	if (flag === "high")
		return {
			label: t("records.range.above"),
			tone: "amber",
			direction: "high",
		};
	return {
		label: t("records.range.within"),
		tone: "neutral",
		direction: "normal",
	};
}

/**
 * Where to draw a range bar: the lab's band and the value's dot, both as a
 * percentage of the track. A two-sided band takes the middle half, so a
 * value as far outside as the band is wide still lands on the track. A
 * one-sided band runs to its open end. `beyond` says the dot is pinned to an
 * edge because the value is further out than the track shows. Null when the
 * lab printed no (usable) range: no bar is better than a made-up one.
 */
export function rangeBar(
	value: number,
	refLow: number | null,
	refHigh: number | null,
): {
	band: [number, number];
	dot: number;
	beyond: "below" | "above" | null;
} | null {
	let band: [number, number];
	let at: number;
	if (refLow !== null && refHigh !== null) {
		if (!(refHigh > refLow)) return null;
		band = [25, 75];
		at = 25 + ((value - refLow) / (refHigh - refLow)) * 50;
	} else if (refHigh !== null) {
		// "< 5": from zero up to the limit, then as far again past it.
		if (!(refHigh > 0)) return null;
		band = [0, 60];
		at = (value / refHigh) * 60;
	} else if (refLow !== null) {
		// "> 40": up to the limit, then open above it.
		const unit = Math.abs(refLow) || 1;
		band = [40, 100];
		at = 40 + ((value - refLow) / unit) * 40;
	} else return null;

	const min = 3;
	const max = 97;
	const beyond = at < min ? "below" : at > max ? "above" : null;
	return { band, dot: Math.min(Math.max(at, min), max), beyond };
}

/** Decimals that suit a value's size: 4.52, 13.4, 142. A whole number stays
 *  whole. */
function decimals(value: number, unit?: string | null) {
	if (Number.isInteger(value)) return 0;
	const size = Math.abs(value);
	if (unit === "%") return size >= 100 ? 0 : 1;
	if (size >= 100) return 0;
	if (size >= 10) return 1;
	if (size >= 1) return 2;
	return 3;
}

/** A value for display (tabular numerals are the caller's class). A missing
 *  one is "—", never 0. */
export function formatValue(
	value: number | null | undefined,
	unit?: string | null,
): string {
	if (value === null || value === undefined || !Number.isFinite(value))
		return "—";
	// Trailing zeros go: 5.10 reads 5.1.
	return formatShort(value, decimals(value, unit));
}

/** The lab's range as printed: "3.5–5", "< 5", "> 40", or "—" for none. */
export function formatRange(
	refLow: number | null,
	refHigh: number | null,
	unit?: string | null,
): string {
	if (refLow !== null && refHigh !== null)
		return `${formatValue(refLow, unit)}–${formatValue(refHigh, unit)}`;
	if (refHigh !== null) return `< ${formatValue(refHigh, unit)}`;
	if (refLow !== null) return `> ${formatValue(refLow, unit)}`;
	return "—";
}

/**
 * The change since the reading before, or null with no reading before. Up
 * and down only: whether up is better depends on the marker, so neither is
 * coloured as good or bad.
 */
export function formatDelta(
	latest: number,
	previous: number | null,
	unit?: string | null,
): { direction: "up" | "down" | "same"; text: string } | null {
	if (previous === null) return null;
	const diff = latest - previous;
	const shown = formatValue(Math.abs(diff), unit);
	if (shown === formatValue(0, unit))
		return { direction: "same", text: t("records.range.noChange") };
	return diff > 0
		? { direction: "up", text: `+${shown}` }
		: { direction: "down", text: `−${shown}` };
}
