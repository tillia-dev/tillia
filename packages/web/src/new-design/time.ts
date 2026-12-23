/**
 * Every place on the thread is a day number: whole days since 1970 on the
 * wall clock, so a day is [n, n + 1), noon is n + 0.5 and no time zone or
 * clock change ever moves a reading.
 */
export const DAY = 86_400_000;

/** "2026-12-22" (or longer) as its day number. */
export const dayOf = (iso: string) =>
	Math.round(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DAY);

/** A wall-clock timestamp written as UTC digits, with its fraction of the day. */
export const momentOf = (iso: string) => Date.parse(iso) / DAY;

/** A true instant, read off the browser's own clock on that day. */
export const localMoment = (iso: string) =>
	momentOf(iso) - new Date(iso).getTimezoneOffset() / 1440;

export const isoOf = (day: number) =>
	new Date(day * DAY).toISOString().slice(0, 10);

/** The browser's own today. */
export function todayNumber() {
	const now = new Date();
	return Math.round(
		Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY,
	);
}

const fmt = (o: Intl.DateTimeFormatOptions) => {
	const f = new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" });
	// Four letters for one month and three for the rest reads as a typo.
	return (day: number) => f.format(day * DAY).replace(/Sept(?!e)/, "Sep");
};
export const weekday = fmt({ weekday: "long" });
export const weekdayShort = fmt({ weekday: "short" });
export const dateLong = fmt({ day: "numeric", month: "long", year: "numeric" });
export const dayMonth = fmt({ day: "numeric", month: "long" });
export const dayMonthShort = fmt({ day: "numeric", month: "short" });
export const monthLong = fmt({ month: "long" });
export const monthShort = fmt({ month: "short" });
export const full = fmt({
	weekday: "long",
	day: "numeric",
	month: "long",
	year: "numeric",
});
export const tag = fmt({ weekday: "short", day: "numeric", month: "short" });

export const yearOf = (day: number) => new Date(day * DAY).getUTCFullYear();
export const dateOf = (day: number) => new Date(day * DAY).getUTCDate();

/** The Monday on or before a day (day 0 was a Thursday). */
export const monday = (day: number) => {
	const d = Math.floor(day);
	return d - ((((d + 3) % 7) + 7) % 7);
};
export const monthStart = (day: number, add = 0) => {
	const d = new Date(Math.floor(day) * DAY);
	return Math.round(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + add) / DAY);
};

/** "1 – 22 December", "28 Nov – 3 Dec", with years when they differ. */
export function stretch(start: number, end: number) {
	if (start === end) return dayMonth(end);
	if (yearOf(start) !== yearOf(end))
		return `${dayMonthShort(start)} ${yearOf(start)} – ${dayMonthShort(end)} ${yearOf(end)}`;
	return monthStart(start) === monthStart(end)
		? `${dateOf(start)} – ${dayMonth(end)}`
		: `${dayMonthShort(start)} – ${dayMonthShort(end)}`;
}

/** How much time is in view, in the words a person would use. */
export function spanWords(days: number) {
	const n = (v: number, unit: string) => `${v} ${unit}${v === 1 ? "" : "s"}`;
	if (days < 12) return n(Math.max(1, Math.round(days)), "day");
	if (days < 75) return n(Math.round(days / 7), "week");
	if (days < 540) return n(Math.round(days / 30.4), "month");
	return `${(days / 365).toFixed(1).replace(".0", "")} years`;
}

/** Hours as "7h 02m"; minutes under an hour as "42m". */
export function hm(hours: number) {
	const m = Math.round(hours * 60);
	return m < 60
		? `${m}m`
		: `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}
/** The same on an axis, where whole hours need no minutes. */
export const hmTick = (hours: number) => hm(hours).replace("h 00m", "h");
/** A fraction of a day as a clock, "6:49". */
export function clock(moment: number) {
	const m = Math.round((moment - Math.floor(moment)) * 1440) % 1440;
	return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}
