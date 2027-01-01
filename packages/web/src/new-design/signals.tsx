/** Any stored type as a lane: how it is drawn, and what its figure says. */
import { type ReactNode, useRef } from "react";
import { type Messages, t } from "@/i18n";
import { formatNumber, formatShort } from "@/i18n/format";
import {
	type Metric,
	type MetricKey,
	metricKeys,
	metrics,
	rawMetric,
} from "@/lib/metrics";
import { axis, bars, Fit, type Ink, ink, line } from "./draw";
import { usePeek } from "./engine";
import { type Series, useSignals, useTypes } from "./series";
import { Figure, Lane, type Side } from "./strip";
import { dayMonthShort, hm, hmTick } from "./time";

type Look = {
	color: Ink;
	/** The least its scale spans. */
	least: number;
	/** Counted from zero: drawn as bars. */
	bars?: boolean;
	/** A gap a line may cross: what isn't measured daily. */
	bridge?: number;
};

const LOOKS: [RegExp, Look][] = [
	[
		/^sleep_(total|deep|light|rem|awake)_hours$/,
		{ color: "sky", least: 1, bars: true },
	],
	[/^sleep_score$/, { color: "sky", least: 20 }],
	[/^sleep_spo2/, { color: "sky", least: 6 }],
	[/^sleep_respiration/, { color: "sky", least: 5 }],
	[/^hrv/, { color: "grass", least: 18 }],
	[/^resting_heart|^heart_rate/, { color: "roof", least: 8 }],
	[/_bp$/, { color: "roof", least: 40, bridge: 14 }],
	[/pulse_wave|vascular/, { color: "roof", least: 3, bridge: 14 }],
	[
		/^(steps|calories_total|intensity)/,
		{ color: "leaf", least: 1, bars: true },
	],
	[/^run_pace|^run_grade/, { color: "straw", least: 60, bridge: 14 }],
	[/^run_|^vo2/, { color: "straw", least: 10, bridge: 14 }],
	[/^stress|^body_battery/, { color: "plum", least: 30 }],
	[/^recovery|^strain|^skin/, { color: "teal", least: 4 }],
	[/^weight$/, { color: "soft", least: 1.6, bridge: 16 }],
];
export const lookOf = (type: string): Look =>
	LOOKS.find(([re]) => re.test(type))?.[1] ?? {
		color: "soft",
		least: 1,
		bridge: 30,
	};

/** The page a type opens: its named one when it has one. */
export const pageOf = (type: string) => {
	const named = metricKeys.find((k) => metrics[k].entity === type);
	return `/metric/${named ?? type}`;
};

/** A type's metric, from the registry's key or the stored type's name. */
export function useMetric(key: string): Metric | undefined {
	const { types } = useTypes();
	if (key in metrics) return metrics[key as MetricKey];
	const named = metricKeys.find((k) => metrics[k].entity === key);
	if (named && named !== "sleep") return metrics[named];
	const raw = types.find((t) => t.type === key);
	return raw && neat(rawMetric(raw, types));
}

const isNamed = (type: string): type is keyof Messages["design"]["names"] =>
	t.has(`design.names.${type}` as "design.names.steps");
/** The app's names in title case read as labels off a file: these are words. */
export const nameOf = (m: Metric) =>
	isNamed(m.entity)
		? t(`design.names.${m.entity}`)
		: // A type the catalogue doesn't have: only the server's own label.
			m.title.replace(
				/ ([A-Z])(?=[a-z])/g,
				(_, c: string) => ` ${c.toLowerCase()}`,
			);

/** Counts and scores come whole; their averages shouldn't grow decimals. */
export function neat(m: Metric): Metric {
	if (/^sleep_.*_hours$/.test(m.entity)) return { ...m, format: hm };
	return /score|heart_rate|hrv|spo2|battery|stress|steps|calories|intensity|_bp$/.test(
		m.entity,
	)
		? { ...m, format: (v) => formatNumber(Math.round(v)) }
		: m;
}

/** A change with its sign, "+3"; null when it rounds to nothing. */
export const signed = (n: number, format: (v: number) => string) => {
	const text = format(Math.abs(n));
	// A raw type writes a small change "0.0" where its 0 is "0".
	return text === format(0) || text === formatNumber(0, 1)
		? null
		: `${n < 0 ? "−" : "+"}${text}`;
};

/** What a figure says: the day's reading, or the stretch's average. */
export function useSaid(
	s: Series | null | undefined,
	format: (v: number) => string,
	o: { bridge?: number | undefined; pair?: Series | null | undefined } = {},
): { value: string | null; note: ReactNode; side: Side } {
	const { day, from, len } = usePeek();
	if (!s) return { value: null, note: "\u00a0", side: null };
	if (len > 1) {
		const now = s.over(from, day);
		const pair = o.pair?.over(from, day);
		if (!now) return { value: null, note: "\u00a0", side: null };
		const before = s.over(from - len, from - 1);
		const change = before && signed(now.mean - before.mean, format);
		return {
			value: `${format(now.mean)}${pair ? `/${format(pair.mean)}` : ""}`,
			note: before
				? change
					? t("design.note.change", { change, n: len })
					: t("design.note.noChange", { n: len })
				: t("design.note.readings", { n: now.n }),
			side: null,
		};
	}
	const value = s.at(day);
	const pair = o.pair?.at(day);
	if (value === undefined) {
		const last = s.latest(day, 120);
		return {
			value: null,
			note: last
				? t("design.note.last", {
						value: format(last.value),
						date: dayMonthShort(last.day),
					})
				: "\u00a0",
			side: null,
		};
	}
	if (s.open(day))
		return { value: format(value), note: t("design.note.soFar"), side: null };
	const u = s.usual(day);
	const side = !u
		? null
		: value > u.hi
			? "above"
			: value < u.lo
				? "below"
				: "within";
	const range = u && { low: format(u.lo), high: format(u.hi) };
	return {
		value: `${format(value)}${pair === undefined ? "" : `/${format(pair)}`}`,
		note: !range
			? "\u00a0"
			: side === "within"
				? t("design.note.usual", range)
				: side === "above"
					? t("design.note.above", range)
					: t("design.note.below", range),
		side,
	};
}

export function SignalLane({
	type,
	metric: given,
	name,
	h,
	tall,
	hero = false,
	to,
}: {
	type: string;
	metric?: Metric | undefined;
	name?: string;
	h: number;
	tall?: number;
	/** The page's own signal: a full scale, gridlines and a heavier line. */
	hero?: boolean;
	to?: string | undefined;
}) {
	const found = useMetric(type);
	const metric = given ?? found;
	const entity = metric?.entity ?? type;
	const look = lookOf(entity);
	const parts = metric?.stack?.entities;
	const wanted = [
		entity,
		...(metric?.pair ? [metric.pair] : []),
		...(metric?.band ?? []),
		...(parts ?? []),
	];
	const got = useSignals(wanted);
	const s = got[entity];
	const pair = metric?.pair ? got[metric.pair] : undefined;
	const [lo, hi] = metric?.band
		? [got[metric.band[0]], got[metric.band[1]]]
		: [undefined, undefined];
	const fit = useRef(new Fit());
	const format = metric?.format ?? formatShort;
	const tick = format === hm ? hmTick : format;
	const said = useSaid(s, format, { pair });
	return (
		<Lane
			name={name ?? (metric ? nameOf(metric) : type)}
			to={hero ? undefined : (to ?? pageOf(entity))}
			h={h}
			{...(tall === undefined ? {} : { tall })}
			className={hero ? "b-lane-hero" : ""}
			draw={(g, v, high) => {
				if (!s || s.count === 0) return;
				const c = ink();
				const top = hero ? 44 : high > 70 ? 24 : 12;
				const bottom = high - (hero ? 22 : 10);
				const lower = parts ? got[parts[0]] : null;
				const upper = parts ? got[parts[1]] : null;
				if (look.bars) {
					const y = bars(g, v, {
						parts:
							lower && upper
								? [
										{ s: lower, color: c.stone },
										{ s: upper, color: c[look.color] },
									]
								: [{ s, color: c[look.color] }],
						fit: fit.current,
						top,
						bottom: high - (hero ? 14 : 1),
						sum: false,
						least: look.least,
						ticks: hero ? 5 : 2,
					});
					axis(g, v, fit.current, y, tick, {
						rules: hero,
						skipZero: !hero,
					});
					return;
				}
				const y = line(g, v, s, {
					color: c[look.color],
					fit: fit.current,
					least: look.least,
					top,
					bottom,
					band: lo && hi ? [lo, hi] : "usual",
					bridge: look.bridge ?? 3,
					weight: hero ? 2.25 : 1.75,
					pair: pair ?? undefined,
					ticks: hero ? 5 : 2,
				});
				axis(g, v, fit.current, y, tick, { rules: hero });
			}}
			figure={
				<Figure
					value={said.value}
					unit={metric?.unit}
					note={said.note}
					side={said.side}
					big={hero}
				/>
			}
		/>
	);
}
