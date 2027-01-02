import { t } from "@/i18n";
import { formatDate, formatNumber } from "@/i18n/format";

/**
 * Garmin's startTimeLocal is a wall clock with no offset, stored by the API
 * as UTC digits. Rendering it in the browser's zone would shift it, so every
 * formatter here reads the UTC components deliberately.
 */
export function localDate(iso: string): Date {
	return new Date(iso);
}

export function formatStartTime(iso: string): string {
	return formatDate(localDate(iso), "time", { utc: true });
}

export function formatDayLabel(iso: string): string {
	return formatDate(localDate(iso), "weekdayLong", { utc: true });
}

export function formatShortDate(iso: string): string {
	return formatDate(localDate(iso), "dayMonth", { utc: true });
}

/** Garmin's own convention: m:ss under an hour, h:mm:ss over it. */
export function formatDuration(seconds: number | null): string {
	if (seconds === null || Number.isNaN(seconds)) return "--";

	const total = Math.round(seconds);
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;

	if (h > 0) {
		return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
	}

	return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatDistance(metres: number | null): string {
	if (!metres) return "--";
	return t("exercise.quantity", {
		value: formatNumber(metres / 1000, 2),
		unit: "km",
	});
}

/** Pace in min/km, the unit runners actually read, rather than m/s. */
export function formatPace(metresPerSecond: number | null): string {
	if (!metresPerSecond || metresPerSecond <= 0) return "--";

	const secondsPerKm = 1000 / metresPerSecond;
	const m = Math.floor(secondsPerKm / 60);
	const s = Math.round(secondsPerKm % 60);

	// 5:60 /km is never right; carry the rounding into the minute.
	const value = s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, "0")}`;

	return t("exercise.quantity", { value, unit: "/km" });
}

/** Pace already in seconds per km, for axis ticks built from that scale. */
export function formatPaceFromSeconds(secondsPerKm: number): string {
	const m = Math.floor(secondsPerKm / 60);
	const s = Math.round(secondsPerKm % 60);

	if (s === 60) return `${m + 1}:00`;

	return `${m}:${String(s).padStart(2, "0")}`;
}

export function paceFromSplit(
	distanceM: number | null,
	durationS: number | null,
): string {
	if (!distanceM || !durationS) return "--";
	return formatPace(distanceM / durationS);
}

/**
 * The list's group heading: the activity's month, with the year only when
 * it isn't this year ("December", "November 2025").
 */
export function monthGroupLabel(iso: string, now = new Date()): string {
	const d = localDate(iso);
	const thisYear = d.getUTCFullYear() === now.getUTCFullYear();
	return formatDate(d, thisYear ? "monthLong" : "monthYearLong", { utc: true });
}

/**
 * Relative day names for the recent past, matching Garmin's list. Falls back
 * to a short date beyond a week, where "Tuesday" stops being unambiguous.
 */
export function formatRelativeDate(iso: string, now = new Date()): string {
	const d = localDate(iso);
	const startOfDay = Date.UTC(
		d.getUTCFullYear(),
		d.getUTCMonth(),
		d.getUTCDate(),
	);
	const startOfToday = Date.UTC(
		now.getUTCFullYear(),
		now.getUTCMonth(),
		now.getUTCDate(),
	);
	const days = Math.round((startOfToday - startOfDay) / 86_400_000);

	if (days === 0) return t("common.today");
	if (days === 1) return t("common.yesterday");
	if (days < 7) return formatDayLabel(iso);

	return formatShortDate(iso);
}
