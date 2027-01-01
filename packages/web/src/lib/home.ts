/**
 * What Home derives from the readings it already has: each metric's latest
 * value against the person's own last 30 days, and a few phrases for them.
 */
import { differenceInCalendarDays } from "date-fns";
import { t } from "@/i18n";
import { formatDate } from "@/i18n/format";
import {
	type Metric,
	type MetricKey,
	metricKeys,
	metrics,
	type Reading,
} from "@/lib/metrics";

/** One metric's latest reading against the person's own last 30 days. */
export type Stat = {
	key: MetricKey;
	metric: Metric;
	latest: Reading;
	display: string;
	/** Median of the readings before the latest, within 30 days; null if fewer than 3. */
	usual: number | null;
	delta: number | null;
	lo: number;
	hi: number;
	spark: number[];
	ageDays: number;
};

const median = (xs: number[]) => {
	const s = [...xs].sort((a, b) => a - b);
	const m = s.length >> 1;
	return s.length % 2
		? (s[m] as number)
		: ((s[m - 1] as number) + (s[m] as number)) / 2;
};

export function statsOf(byEntity: Map<string, Reading[]>, today: Date): Stat[] {
	return metricKeys.flatMap((key) => {
		const metric: Metric = metrics[key];
		const series = byEntity.get(metric.entity) ?? [];
		const latest = series.at(-1);
		if (!latest) return [];
		const window = series.filter(
			(r) => differenceInCalendarDays(latest.date, r.date) < 30,
		);
		const before = window.filter((r) => r !== latest);
		const usual =
			before.length >= 3 ? median(before.map((r) => r.value)) : null;
		const values = window.map((r) => r.value);
		const pair = metric.pair ? byEntity.get(metric.pair)?.at(-1) : undefined;
		return [
			{
				key,
				metric,
				latest,
				display: `${metric.format(latest.value)}${pair ? `/${metric.format(pair.value)}` : ""}`,
				usual,
				delta: usual === null ? null : latest.value - usual,
				lo: Math.min(...values),
				hi: Math.max(...values),
				spark: series.slice(-30).map((r) => r.value),
				ageDays: differenceInCalendarDays(today, latest.date),
			},
		];
	});
}

/** "+2 bpm vs usual", or that it is in line; null with nothing to compare. */
export function vsUsual(s: Stat) {
	if (s.delta === null) return null;
	const text = s.metric.format(Math.abs(s.delta));
	if (text === s.metric.format(0)) return t("home.usual.inLine");
	const change = `${s.delta < 0 ? "−" : "+"}${text}`;
	return s.metric.unit
		? t("home.usual.changeUnit", { change, unit: s.metric.unit })
		: t("home.usual.change", { change });
}

/** Where today's HRV sits against the balanced range Garmin computed. */
export function hrvBand(byEntity: Map<string, Reading[]>) {
	const hrv = byEntity.get("hrv_last_night_avg")?.at(-1);
	const lo = byEntity.get("hrv_balanced_low")?.at(-1);
	const hi = byEntity.get("hrv_balanced_upper")?.at(-1);
	if (!hrv || !lo || !hi) return null;
	return {
		value: hrv.value,
		lo: lo.value,
		hi: hi.value,
		state:
			hrv.value < lo.value
				? "below"
				: hrv.value > hi.value
					? "above"
					: "within",
	} as const;
}

/**
 * "Today", "Yesterday", else "20 Nov": day-month, as the charts and Documents
 * write it. `inline`: as it reads inside a sentence, after "since".
 */
export function dayLabel(date: Date, inline = false) {
	const now = new Date();
	const diff = differenceInCalendarDays(now, date);
	if (diff === 0) return inline ? t("home.day.today") : t("common.today");
	if (diff === 1)
		return inline ? t("home.day.yesterday") : t("common.yesterday");
	const day = formatDate(
		date,
		date.getFullYear() === now.getFullYear() ? "dayMonth" : "dayMonthYear",
	);
	return inline ? t("home.day.date", { date: day }) : day;
}

/** What an early-warning flag says: informational, never a diagnosis. */
export function flagWords(kind: "illness" | "strain") {
	return {
		label: t(`home.flags.${kind}.label`),
		advice: t(`home.flags.${kind}.advice`),
	};
}
