import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { t } from "@/i18n";
import { formatNumber } from "@/i18n/format";
import type { Metric } from "@/lib/metrics";
import { niceTicks } from "@/lib/ticks";
import { Composition } from "./composition";
import { useCycles } from "./cycle-data";
import { usePeek, useSettled, useThread } from "./engine";
import { CycleLane, HeartLane, SleepLane, TrainLane } from "./lanes";
import { Entry, usePage } from "./page";
import {
	type Series,
	USUAL_DAYS,
	useActs,
	useFitness,
	useSignals,
	useTypes,
} from "./series";
import { lookOf, nameOf, SignalLane, signed, useMetric } from "./signals";
import { Group, Strip } from "./strip";
import {
	dateLong,
	dayMonth,
	stretch,
	weekday,
	weekdayShort,
	yearOf,
} from "./time";

export function MetricPage({ metricKey }: { metricKey: string }) {
	usePage(`metric ${metricKey}`, { wide: 84, phone: 40 });
	const metric = useMetric(metricKey);
	const { isPending } = useTypes();
	const { first } = useThread();
	const { acts } = useActs();
	const fitness = useFitness(first);
	const cycles = useCycles();
	const got = useSignals([metric?.entity ?? metricKey]);
	const s = got[metric?.entity ?? metricKey];

	if (!metric)
		return isPending ? null : (
			<Entry title={t("design.metric.unknownTitle")}>
				<p>
					{t.rich("design.metric.unknown", {
						all: (words) => <Link to="/data">{words}</Link>,
					})}
				</p>
			</Entry>
		);
	const title = nameOf(metric);
	const near = (type: RegExp) => !type.test(metric.entity);
	return (
		<>
			<Entry className="b-entry-metric" over={<Over />} title={title}>
				{s ? (
					<Said s={s} metric={metric} />
				) : s === null ? (
					<p>{t("design.metric.empty")}</p>
				) : (
					<p>{"\u00a0"}</p>
				)}
			</Entry>
			<Strip label={title}>
				<SignalLane
					key={metric.entity}
					type={metric.entity}
					metric={metric}
					name={
						metric.label && metricKey !== "body-composition"
							? metric.label
							: title
					}
					h={210}
					tall={320}
					hero
				/>
				<Group>{t("design.metric.sameDays")}</Group>
				{near(/^sleep_(total|score)/) && (
					<SleepLane h={64} tall={86} to="/metric/sleep" />
				)}
				{near(/^resting_heart/) && <HeartLane h={56} tall={70} />}
				{near(/^hrv_last/) && (
					<SignalLane
						type="hrv_last_night_avg"
						name={t("design.names.hrv_last_night_avg")}
						h={56}
						tall={70}
					/>
				)}
				<TrainLane h={58} tall={78} acts={acts} fitness={fitness} />
				{cycles && <CycleLane h={48} tall={60} view={cycles} to="/cycle" />}
			</Strip>
			{s && s.count > 6 && (
				<div className="b-below">
					<Spread s={s} metric={metric} />
					{s.count > 60 && <Weekdays s={s} metric={metric} />}
				</div>
			)}
			{metricKey === "body-composition" && <Composition />}
		</>
	);
}

function Over() {
	const { day, from, len } = useThread();
	return len > 1
		? t("design.metric.overStretch", { stretch: stretch(from, day), n: len })
		: t("design.weekdayDate", {
				weekday: weekday(day),
				date: dayMonth(day),
			});
}

const withUnit = (m: Metric, v: number) =>
	m.unit
		? t("design.withUnit", { value: m.format(v), unit: m.unit })
		: m.format(v);

/** A stretch's average against the one before, `n` days each. */
function against(change: number, n: number, m: Metric) {
	if (signed(change, m.format) === null) return t("design.metric.same", { n });
	const gap = withUnit(m, Math.abs(change));
	return change > 0
		? t("design.metric.higher", { gap, n })
		: t("design.metric.lower", { gap, n });
}

function Said({ s, metric }: { s: Series; metric: Metric }) {
	const { day, from, len } = useThread();
	const f = metric.format;
	if (len > 1) {
		const now = s.over(from, day);
		const before = s.over(from - len, from - 1);
		if (!now) return <p>{t("design.metric.noneInStretch")}</p>;
		return (
			<p>
				{t("design.metric.average", {
					mean: withUnit(metric, now.mean),
					low: f(now.min),
					high: f(now.max),
				})}{" "}
				{before && against(now.mean - before.mean, len, metric)}{" "}
				{now.n < len && t("design.metric.measuredOn", { n: now.n, days: len })}
			</p>
		);
	}
	const value = s.at(day);
	const year = s.over(day - 364, day);
	const u = s.open(day) ? null : s.usual(day);
	const last = s.latest(day, day - s.first);
	const find = (v: number) => {
		for (let d = day; d > day - 365; d--) if (s.at(d) === v) return d;
		return day;
	};
	const reading = () => {
		if (value === undefined)
			return last
				? t("design.metric.notThisDay", {
						value: withUnit(metric, last.value),
						date:
							yearOf(last.day) === yearOf(day)
								? dayMonth(last.day)
								: dateLong(last.day),
					})
				: t("design.metric.noneByThisDay");
		const said = withUnit(metric, value);
		if (s.open(day)) return t("design.metric.soFar", { value: said });
		if (!u) return t("design.metric.reading", { value: said });
		const usual = { value: said, low: f(u.lo), high: f(u.hi) };
		return value > u.hi
			? t("design.metric.above", usual)
			: value < u.lo
				? t("design.metric.below", usual)
				: t("design.metric.within", usual);
	};
	return (
		<>
			<p>
				{reading()}{" "}
				{year &&
					year.n > 30 &&
					t("design.metric.year", {
						low: f(year.min),
						lowDate: dayMonth(find(year.min)),
						high: f(year.max),
						highDate: dayMonth(find(year.max)),
					})}
			</p>
			{u && (
				<p className="b-fine">{t("design.metric.band", { n: USUAL_DAYS })}</p>
			)}
		</>
	);
}

/** How the year's readings are spread, and where this one sits among them. */
function Spread({ s, metric }: { s: Series; metric: Metric }) {
	const settled = useSettled();
	const { day, from, len } = usePeek();
	const end = settled.day;
	const { bins, step, lo, hi, total, mid } = useMemo(() => {
		const all = s.list(end - 364, end);
		const [a, b] = [Math.min(...all), Math.max(...all)];
		const nice = niceTicks(a, b, 14);
		const step = nice ? (nice.ticks[1] ?? 1) - (nice.ticks[0] ?? 0) : 1;
		const [lo, hi] = nice?.domain ?? [a, b];
		const bins = new Array<number>(
			Math.max(1, Math.round((hi - lo) / step) + 1),
		).fill(0);
		for (const v of all) {
			const i = Math.floor((v - lo) / step + 1e-9);
			bins[i] = (bins[i] ?? 0) + 1;
		}
		// Whole readings belong in the middle of their bar.
		const mid = step === 1 && all.every(Number.isInteger) ? 0.5 : 0;
		return { bins, step, lo, hi, total: all.length, mid };
	}, [s, end]);
	const open = len === 1 && s.open(day);
	const value =
		len > 1 ? s.over(from, day)?.mean : open ? undefined : s.at(day);
	const W = 560;
	const H = 170;
	const most = Math.max(...bins, 1);
	const w = W / bins.length;
	const at = value === undefined ? null : ((value - lo) / step + mid) * w;
	const mine =
		value === undefined ? -1 : Math.floor((value - lo) / step + 1e-9);
	const lower =
		value === undefined
			? 0
			: s.list(end - 364, end).filter((v) => v < value).length / (total || 1);
	const every = Math.ceil(bins.length / 7);
	const color = `var(--b-${lookOf(metric.entity).color})`;
	if (total === 0) return null;
	return (
		<figure className="b-spread">
			<figcaption>
				<h2>{t("design.metric.spread.title")}</h2>
				<p>
					{open
						? t("design.metric.spread.stillOpen")
						: value === undefined
							? t("design.metric.spread.noReading")
							: total < 20
								? t("design.metric.spread.few", {
										n: total,
										date: dateLong(end),
									})
								: t("design.metric.spread.higherThan", {
										value: metric.format(value),
										percent: Math.round(lower * 100),
										n: total,
									})}
				</p>
			</figcaption>
			<svg
				viewBox={`-6 -26 ${W + 12} ${H + 52}`}
				role="img"
				aria-label={t("design.metric.spread.chart", {
					low: metric.format(lo),
					high: metric.format(hi),
				})}
			>
				{bins.map((n, i) => (
					<g key={i}>
						<rect
							x={i * w + 1}
							width={Math.max(1, w - 2)}
							y={H - (n / most) * H}
							height={(n / most) * H}
							rx={2}
							fill={color}
							opacity={i === mine ? 1 : 0.38}
						/>
						{i % every === 0 && (
							<text
								x={(i + mid) * w}
								y={H + 19}
								textAnchor={mid ? "middle" : undefined}
							>
								{metric.format(lo + i * step)}
							</text>
						)}
					</g>
				))}
				<line x1={0} x2={W} y1={H} y2={H} className="b-base" />
				{at !== null && (
					<g className="b-pin" style={{ transform: `translateX(${at}px)` }}>
						<line y1={-8} y2={H} />
						<circle cy={-10} r={5} />
					</g>
				)}
			</svg>
		</figure>
	);
}

/** A Monday, to name the days of the week by: day 0 was a Thursday. */
const MONDAY = 4;

/** Each weekday's average over the same year, with its middle half. */
function Weekdays({ s, metric }: { s: Series; metric: Metric }) {
	const { day: end } = useSettled();
	const rows = useMemo(() => {
		const by: number[][] = Array.from({ length: 7 }, () => []);
		for (let d = end - 364; d <= end; d++) {
			const v = s.at(d);
			if (v !== undefined && !s.open(d)) by[(((d + 3) % 7) + 7) % 7]?.push(v);
		}
		return by.map((vs) => {
			const all = vs.sort((a, b) => a - b);
			const q = (p: number) => all[Math.round((all.length - 1) * p)] ?? 0;
			return {
				n: all.length,
				mean: all.reduce((a, b) => a + b, 0) / (all.length || 1),
				lo: q(0.25),
				hi: q(0.75),
			};
		});
	}, [s, end]);
	const now = (((end + 3) % 7) + 7) % 7;
	// A weekday never measured is no low point.
	const some = rows.filter((r) => r.n > 0);
	const lo = Math.min(...some.map((r) => r.lo));
	const hi = Math.max(...some.map((r) => r.hi));
	const W = 560;
	const H = 170;
	// Averages of whole readings a few apart need their decimal to differ.
	const near =
		Math.max(...some.map((r) => r.mean)) -
			Math.min(...some.map((r) => r.mean)) <
			5 && metric.format(10.52) === formatNumber(11);
	const say = (v: number) => (near ? formatNumber(v, 1) : metric.format(v));
	const y = (v: number) => H - 14 - ((v - lo) / (hi - lo || 1)) * (H - 36);
	const color = `var(--b-${lookOf(metric.entity).color})`;
	const means = some.map((r) => r.mean);
	const best = rows.findIndex((r) => r.n > 0 && r.mean === Math.max(...means));
	const least = rows.findIndex((r) => r.n > 0 && r.mean === Math.min(...means));
	if (some.length < 2) return null;
	return (
		<figure className="b-spread">
			<figcaption>
				<h2>{t("design.metric.weekdays.title")}</h2>
				<p>
					{t("design.metric.weekdays.about", {
						high: weekday(MONDAY + best),
						low: weekday(MONDAY + least),
					})}
				</p>
			</figcaption>
			<svg
				viewBox={`-6 -26 ${W + 12} ${H + 52}`}
				role="img"
				aria-label={t("design.metric.weekdays.chart")}
			>
				{rows.map((r, i) => {
					const x = (i + 0.5) * (W / 7);
					return (
						<g key={i} opacity={r.n ? 1 : 0}>
							<rect
								x={x - 11}
								width={22}
								y={y(r.hi)}
								height={Math.max(3, y(r.lo) - y(r.hi))}
								rx={3}
								fill={color}
								opacity={i === now ? 0.5 : 0.24}
							/>
							<circle
								cx={x}
								cy={y(r.mean)}
								r={5}
								fill={color}
								className="b-ringed"
							/>
							<text x={x + 17} y={y(r.mean) + 4}>
								{say(r.mean)}
							</text>
							<text
								x={x}
								y={H + 19}
								textAnchor="middle"
								className={i === now ? "b-strong" : ""}
							>
								{weekdayShort(MONDAY + i)}
							</text>
						</g>
					);
				})}
				<line x1={0} x2={W} y1={H} y2={H} className="b-base" />
			</svg>
		</figure>
	);
}
