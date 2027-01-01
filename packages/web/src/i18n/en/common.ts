/** Words and units more than one part of the app uses. */
export default {
	cancel: "Cancel",
	save: "Save",
	close: "Close",
	back: "Back",
	tryAgain: "Try again",
	tryAgainSoon: "Try again in a moment.",
	notSet: "Not set",
	notAvailable: "N/A",
	today: "Today",
	yesterday: "Yesterday",
	male: "Male",
	female: "Female",
	days: "{n, plural, one {# day} other {# days}}",
	weeks: "{n, plural, one {# week} other {# weeks}}",
	months: "{n, plural, one {# month} other {# months}}",
	/** `n` is already written out: it can be "2.5". */
	yearsWritten: "{n} years",
	sessions: "{n, plural, one {# session} other {# sessions}}",
	/** A duration: "7h 02m", "7h", "42m". Minutes come padded. */
	hoursMinutes: "{h}h {m}m",
	hours: "{h}h",
	minutes: "{m}m",
	/** Between the last two of a list. */
	and: "and",
} as const;
