import { Link } from "@tanstack/react-router";
import { isThisYear, isToday, isYesterday } from "date-fns";
import { ArrowDownRight, ArrowUpRight, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { formatDate, formatNumber } from "@/i18n/format";
import {
	type Metric,
	type MetricKey,
	metrics,
	type Reading,
	toneClass,
} from "@/lib/metrics";
import { cn } from "@/lib/utils";

// How many readings a card's sparkline shows.
const SPARK = 7;

/** A metric's latest reading, its change and a sparkline, Withings-style;
 *  nothing when it has no reading. Opens the metric's page. */
export function MetricCard({
	metricKey,
	metric: given,
	byEntity,
}: {
	/** A registry key, or a raw type when `metric` is given. */
	metricKey: string;
	metric?: Metric;
	byEntity: Map<string, Reading[]>;
}) {
	const metric: Metric = given ?? metrics[metricKey as MetricKey];
	const Icon = metric.icon;
	const series = byEntity.get(metric.entity) ?? [];
	const latest = series.at(-1);
	if (!latest) return null;
	const previous = series.at(-2);
	const pair = metric.pair ? byEntity.get(metric.pair)?.at(-1) : undefined;

	return (
		<Link to="/metric/$metric" params={{ metric: metricKey }} className="block">
			<Card
				className="gap-0 rounded-3xl py-0 transition-colors hover:bg-muted/40"
				style={areaColor(metric)}
			>
				<div className="flex flex-col gap-1 px-5 pt-4 pb-4">
					<div className="flex items-center justify-between gap-3">
						<div className="flex min-w-0 items-center gap-2 font-medium">
							<Icon
								className={cn(
									"size-4 shrink-0",
									metric.color ? "text-primary" : toneClass[metric.tone],
								)}
							/>
							<span className="truncate">{metric.title}</span>
						</div>
						<span className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground">
							{when(latest.date)}
							<ChevronRight className="size-4 text-foreground" />
						</span>
					</div>
					{/* The number keeps its width; the chart takes what's left,
					    scaling down rather than drawing over it. */}
					<div className="flex items-end justify-between gap-4">
						<div className="flex shrink-0 flex-col gap-1">
							<div className="flex items-baseline gap-1 whitespace-nowrap">
								<span className="text-4xl font-semibold tracking-tight tabular-nums">
									{metric.format(latest.value)}
									{pair && `/${metric.format(pair.value)}`}
								</span>
								{metric.unit && (
									<span className="text-lg font-semibold">{metric.unit}</span>
								)}
							</div>
							{previous && !metric.pair && (
								<Delta
									metric={metric}
									from={previous.value}
									to={latest.value}
								/>
							)}
						</div>
						<div className="flex min-w-0 flex-1 justify-end pb-1">
							{metric.stack ? (
								<StackBars
									totals={series.slice(-SPARK)}
									bottom={byEntity.get(metric.stack.entities[0]) ?? []}
									top={byEntity.get(metric.stack.entities[1]) ?? []}
								/>
							) : metric.pair ? (
								<RangeBars
									high={series.slice(-SPARK)}
									low={byEntity.get(metric.pair) ?? []}
									color={metric.color ? "var(--primary)" : undefined}
								/>
							) : (
								<Sparkline values={series.slice(-SPARK).map((r) => r.value)} />
							)}
						</div>
					</div>
				</div>
				{metric.also && (
					<div className="grid grid-flow-col auto-cols-fr divide-x border-t">
						{metric.also.map((a) => {
							const s = byEntity.get(a.entity) ?? [];
							const last = s.at(-1);
							const before = s.at(-2);
							return (
								<div key={a.entity} className="flex flex-col gap-0.5 px-5 py-3">
									<span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
										{a.label}
									</span>
									<span className="text-xl font-semibold tabular-nums">
										{last ? a.format(last.value) : "–"}
									</span>
									{last && before && (
										<span className="text-xs text-muted-foreground tabular-nums">
											{t("metrics.card.since", {
												change: signed(last.value - before.value, a.format),
												date: when(before.date, true),
											})}
										</span>
									)}
								</div>
							);
						})}
					</div>
				)}
			</Card>
		</Link>
	);
}

/** An area's colour in place of --primary, for everything under it. */
export function areaColor(metric: Metric) {
	return metric.color
		? ({ "--primary": metric.color } as React.CSSProperties)
		: undefined;
}

/** The change since the reading before, in the metric's own unit. */
function Delta({
	metric,
	from,
	to,
}: {
	metric: Metric;
	from: number;
	to: number;
}) {
	return (
		<DeltaPill diff={to - from} format={metric.format} unit={metric.unit} />
	);
}

/** A signed change in a pill, its arrow pointing the way it went. */
export function DeltaPill({
	diff,
	format,
	unit,
}: {
	diff: number;
	format: (v: number) => string;
	unit?: string | undefined;
}) {
	const Arrow = diff < 0 ? ArrowDownRight : ArrowUpRight;
	return (
		<span className="inline-flex w-fit items-center gap-1 rounded-full bg-primary/10 py-0.5 pr-2.5 pl-0.5 text-sm font-medium text-primary tabular-nums">
			<span className="grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
				{diff === 0 ? (
					<span className="size-1.5 rounded-full bg-current" />
				) : (
					<Arrow className="size-3.5" strokeWidth={2.5} />
				)}
			</span>
			{signed(diff, format)}
			{unit ? ` ${unit}` : null}
		</span>
	);
}

function signed(diff: number, format: (v: number) => string) {
	const text = format(Math.abs(diff));
	// A change that rounds to nothing reads as none, not "+0.0" (which a raw
	// type writes where its 0 is "0").
	if (text === format(0) || text === formatNumber(0, 1)) return format(0);
	return `${diff < 0 ? "−" : "+"}${text}`;
}

/** `inline`: mid-sentence, "since yesterday". */
export function when(date: Date, inline = false) {
	if (isToday(date))
		return inline ? t("metrics.card.today") : t("common.today");
	if (isYesterday(date))
		return inline ? t("metrics.card.yesterday") : t("common.yesterday");
	const text = formatDate(date, isThisYear(date) ? "dayMonth" : "dayMonthYear");
	return inline ? t("metrics.card.onDate", { date: text }) : text;
}

const W = 128;
const H = 40;
const R = 3;

function Sparkline({ values }: { values: number[] }) {
	const min = Math.min(...values);
	const max = Math.max(...values);
	const x = (i: number) =>
		values.length === 1 ? W / 2 : R + (i * (W - 2 * R)) / (values.length - 1);
	// A flat series sits in the middle rather than on the floor.
	const y = (v: number) =>
		max === min ? H / 2 : H - R - ((v - min) / (max - min)) * (H - 2 * R);
	return (
		<svg
			viewBox={`0 0 ${W} ${H}`}
			className="h-auto w-full max-w-32"
			aria-hidden
		>
			<polyline
				points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
				fill="none"
				stroke="var(--primary)"
				strokeWidth={2}
				strokeLinejoin="round"
			/>
			{values.map((v, i) => (
				<circle
					key={i}
					cx={x(i)}
					cy={y(v)}
					r={R - 0.5}
					fill="var(--card)"
					stroke="var(--primary)"
					strokeWidth={1.5}
				/>
			))}
		</svg>
	);
}

/** Calories: one bar per day, its bottom part faint under the top. */
function StackBars({
	totals,
	bottom,
	top,
}: {
	totals: Reading[];
	bottom: Reading[];
	top: Reading[];
}) {
	const on = (rs: Reading[], d: Date) =>
		rs.find((r) => r.date.getTime() === d.getTime())?.value ?? 0;
	const days = totals.map((r) => ({
		b: on(bottom, r.date),
		t: on(top, r.date),
	}));
	const max = Math.max(...days.map((d) => d.b + d.t), 1);
	const slot = W / Math.max(days.length, 1);
	const w = Math.min(slot * 0.6, 12);
	const h = (v: number) => (v / max) * H;
	return (
		<svg
			viewBox={`0 0 ${W} ${H}`}
			className="h-auto w-full max-w-32"
			aria-hidden
		>
			{days.map((d, i) => {
				const x = i * slot + (slot - w) / 2;
				return (
					<g key={i} fill="var(--primary)">
						<rect
							x={x}
							y={H - h(d.b)}
							width={w}
							height={h(d.b)}
							opacity={0.35}
						/>
						<rect
							x={x}
							y={H - h(d.b + d.t)}
							width={w}
							height={h(d.t)}
							rx={1.5}
						/>
					</g>
				);
			})}
		</svg>
	);
}

/** Blood pressure: one bar per reading, from diastolic up to systolic. */
function RangeBars({
	high,
	low,
	color = "var(--heart)",
}: {
	high: Reading[];
	low: Reading[];
	/** Blood pressure's rose unless an area colour is given. */
	color?: string;
}) {
	const pairs = high.flatMap((h) => {
		const l = low.find((r) => r.date.getTime() === h.date.getTime());
		return l ? [{ high: h.value, low: l.value }] : [];
	});
	const min = Math.min(...pairs.map((p) => p.low));
	const max = Math.max(...pairs.map((p) => p.high));
	const y = (v: number) => H - R - ((v - min) / (max - min || 1)) * (H - 2 * R);
	const step = (W - 2 * R) / Math.max(pairs.length - 1, 1);
	return (
		<svg
			viewBox={`0 0 ${W} ${H}`}
			className="h-auto w-full max-w-32"
			aria-hidden
		>
			{pairs.map((p, i) => {
				const cx = pairs.length === 1 ? W / 2 : R + i * step;
				return (
					<g key={i} stroke={color} strokeWidth={1.5}>
						<line x1={cx} x2={cx} y1={y(p.high)} y2={y(p.low)} />
						<circle cx={cx} cy={y(p.high)} r={R - 0.5} fill="var(--card)" />
						<circle cx={cx} cy={y(p.low)} r={R - 0.5} fill="var(--card)" />
					</g>
				);
			})}
		</svg>
	);
}
