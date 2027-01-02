/** Dates, numbers and durations as the active language writes them. */
import { t, tag } from ".";

/** The ways a date is written, from short to long. British: "Mon 26 Oct". */
const DATES = {
	dayMonth: { day: "numeric", month: "short" },
	dayMonthYear: { day: "numeric", month: "short", year: "numeric" },
	dayMonthLong: { day: "numeric", month: "long" },
	dayMonthYearLong: { day: "numeric", month: "long", year: "numeric" },
	weekdayDayMonth: { weekday: "short", day: "numeric", month: "short" },
	weekdayDayMonthYear: {
		weekday: "short",
		day: "numeric",
		month: "short",
		year: "numeric",
	},
	full: { weekday: "long", day: "numeric", month: "long", year: "numeric" },
	month: { month: "short" },
	monthLong: { month: "long" },
	monthYear: { month: "short", year: "numeric" },
	monthYearLong: { month: "long", year: "numeric" },
	weekday: { weekday: "short" },
	weekdayLong: { weekday: "long" },
	time: { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;
export type DateStyle = keyof typeof DATES;

const formatters = new Map<string, Intl.DateTimeFormat | Intl.NumberFormat>();
/** Making one is slow, and charts ask for hundreds. */
function cached<F extends Intl.DateTimeFormat | Intl.NumberFormat>(
	key: string,
	build: () => F,
) {
	const found = formatters.get(`${tag()} ${key}`) as F | undefined;
	if (found) return found;
	const made = build();
	formatters.set(`${tag()} ${key}`, made);
	return made;
}

/**
 * A date in one of the styles above. `utc` for a wall clock kept as UTC
 * digits (Garmin's local times, the new design's day numbers), which the
 * browser's own zone would shift.
 */
export function formatDate(
	date: Date | number,
	style: DateStyle,
	{ utc = false } = {},
) {
	const text = cached(
		`${style} ${utc}`,
		() =>
			new Intl.DateTimeFormat(tag(), {
				...DATES[style],
				...(utc && { timeZone: "UTC" }),
			}),
	).format(date);
	// French says "premier", and Intl doesn't: "1er décembre".
	if (tag().startsWith("fr")) return text.replace(/\b1 (?=\p{L})/u, "1er ");
	// Portugal has no short weekday in Intl: "segunda" where there's room for
	// "seg.".
	if (tag() === "pt-PT" && "weekday" in DATES[style])
		return DATES[style].weekday === "short"
			? text.replace(/^\p{L}+/u, (day) => `${day.slice(0, 3)}.`)
			: text;
	if (!tag().startsWith("en")) return text;
	// Four letters for one month and three for the rest reads as a typo, and
	// "Mon, 26 Oct" is two things where "Mon 26 Oct" is one.
	return text.replace(/Sept(?!e)/, "Sep").replace(/^(\p{L}+),/u, "$1");
}

/** A number with exactly `digits` decimals: "1,234", "7.5"; "1 234", "7,5". */
export const formatNumber = (value: number, digits = 0) =>
	cached(
		`number ${digits}`,
		() =>
			new Intl.NumberFormat(tag(), {
				minimumFractionDigits: digits,
				maximumFractionDigits: digits,
			}),
	).format(value);

/** The same with decimals only when it has some: "2", "2.5". */
export const formatShort = (value: number, digits = 1) =>
	cached(
		`short ${digits}`,
		() => new Intl.NumberFormat(tag(), { maximumFractionDigits: digits }),
	).format(value);

/** Whether a value is nothing once rounded to `digits` decimals. */
export const roundsToZero = (value: number, digits = 0) =>
	Number(value.toFixed(digits)) === 0;

/** Hours as "7h 02m"; under an hour as "42m". */
export function formatHours(hours: number) {
	const total = Math.round(hours * 60);
	const m = total % 60;
	return total < 60
		? t("common.minutes", { m: String(m) })
		: t("common.hoursMinutes", {
				h: String(Math.floor(total / 60)),
				m: String(m).padStart(2, "0"),
			});
}
