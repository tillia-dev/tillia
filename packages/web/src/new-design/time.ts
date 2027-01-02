/**
 * Every place on the thread is a day number: whole days since 1970 on the
 * wall clock, so a day is [n, n + 1), noon is n + 0.5 and no time zone or
 * clock change ever moves a reading.
 */
import { t } from "@/i18n";
import { type DateStyle, formatDate, formatHours } from "@/i18n/format";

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

const fmt = (style: DateStyle) => (day: number) =>
	formatDate(day * DAY, style, { utc: true });
export const weekday = fmt("weekdayLong");
export const weekdayShort = fmt("weekday");
export const dateLong = fmt("dayMonthYearLong");
export const dayMonth = fmt("dayMonthLong");
export const dayMonthShort = fmt("dayMonth");
const dayMonthYear = fmt("dayMonthYear");
export const monthLong = fmt("monthLong");
export const monthShort = fmt("month");
export const monthYear = fmt("monthYearLong");
export const full = fmt("full");
export const tag = fmt("weekdayDayMonth");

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
	const [from, to] =
		yearOf(start) !== yearOf(end)
			? [dayMonthYear(start), dayMonthYear(end)]
			: monthStart(start) === monthStart(end)
				? [String(dateOf(start)), dayMonth(end)]
				: [dayMonthShort(start), dayMonthShort(end)];
	return t("design.stretch", { start: from, end: to });
}

/** How much time is in view, in the words a person would use. */
export function spanWords(days: number) {
	if (days < 12) return t("common.days", { n: Math.max(1, Math.round(days)) });
	if (days < 75) return t("common.weeks", { n: Math.round(days / 7) });
	if (days < 540) return t("common.months", { n: Math.round(days / 30.4) });
	return t("design.years", { n: Number((days / 365).toFixed(1)) });
}

/** Hours as "7h 02m"; minutes under an hour as "42m". */
export const hm = formatHours;
/** The same on an axis, where whole hours need no minutes. */
export function hmTick(hours: number) {
	const m = Math.round(hours * 60);
	return m >= 60 && m % 60 === 0
		? t("common.hours", { h: String(m / 60) })
		: hm(hours);
}
/** A fraction of a day as a clock, "6:49". */
export function clock(moment: number) {
	const m = Math.round((moment - Math.floor(moment)) * 1440) % 1440;
	return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}
