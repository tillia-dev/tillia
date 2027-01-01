import { Moon } from "lucide-react";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import type { SleepNight } from "@/api/sleep.query";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { formatDate, formatHours, formatNumber } from "@/i18n/format";

type Stage = SleepNight["stages"][number]["stage"];

// Lanes top to bottom, as Whoop and Garmin stack them: the deeper the sleep,
// the lower the lane.
const stages: { stage: Stage; label: string }[] = [
	{
		stage: "awake",
		get label() {
			return t("metrics.night.awake");
		},
	},
	{
		stage: "rem",
		get label() {
			return t("metrics.night.rem");
		},
	},
	{
		stage: "light",
		get label() {
			return t("metrics.night.light");
		},
	},
	{
		stage: "deep",
		get label() {
			return t("metrics.night.deep");
		},
	},
];
const laneOf = Object.fromEntries(stages.map((s, i) => [s.stage, i])) as Record<
	Stage,
	number
>;
const colour = (stage: Stage) => `var(--sleep-${stage})`;

/** A night: score, quality and duration over its hypnogram. */
export function SleepNightCard({
	night,
	aside,
	detail = false,
}: {
	night: SleepNight;
	/** Top right on Home: the date and a chevron. */
	aside?: ReactNode;
	/** The Sleep page adds the heart rate and each stage's share. */
	detail?: boolean;
}) {
	// A night known by its totals only (a WHOOP export) brings them along.
	const seconds =
		night.totals ??
		(Object.fromEntries(
			stages.map(({ stage }) => [
				stage,
				night.stages
					.filter((s) => s.stage === stage)
					.reduce((sum, s) => sum + (s.end - s.start) / 1000, 0),
			]),
		) as Record<Stage, number>);
	// Time asleep, as Garmin counts it: everything but awake.
	const asleep = seconds.deep + seconds.light + seconds.rem;
	const [ref, width] = useWidth();

	return (
		// A card among Home's cards; on the Sleep page it is the page itself,
		// without a frame to spend space on.
		<Shell framed={!detail}>
			{/* On the Sleep page the page's own top row names it and its night. */}
			{!detail && (
				<div className="flex items-center justify-between gap-4">
					<span className="flex items-center gap-2 font-medium">
						<Moon className="size-4 text-primary" />
						{t("metrics.names.sleep")}
					</span>
					{aside}
				</div>
			)}
			<div className="grid grid-cols-3 items-end gap-2">
				<span className="text-5xl leading-none font-semibold tracking-tight tabular-nums">
					{night.score ?? "–"}
				</span>
				<Figure
					value={quality(night.quality)}
					label={t("metrics.night.quality")}
				/>
				<Figure value={duration(asleep)} label={t("metrics.night.asleep")} />
			</div>
			<div ref={ref} className="flex min-h-[124px] flex-col gap-3">
				{width > 0 && (
					<>
						{night.stages.length > 0 ? (
							<Hypnogram night={night} width={width} />
						) : (
							<NoTimeline night={night} />
						)}
						{detail && night.heartRate.length > 1 && (
							<HeartRate night={night} width={width} />
						)}
					</>
				)}
			</div>
			{detail && <Breakdown seconds={seconds} asleep={asleep} />}
		</Shell>
	);
}

function Shell({ framed, children }: { framed: boolean; children: ReactNode }) {
	return framed ? (
		<Card className="gap-5 rounded-3xl px-5 py-4">{children}</Card>
	) : (
		<div className="flex flex-col gap-5">{children}</div>
	);
}

function Figure({ value, label }: { value: string; label: string }) {
	return (
		<div className="flex flex-col">
			<span className="text-lg leading-tight font-semibold tabular-nums">
				{value}
			</span>
			<span className="text-sm text-muted-foreground">{label}</span>
		</div>
	);
}

// Drawn at the card's real width, so corners stay round and text unstretched.
function useWidth() {
	const ref = useRef<HTMLDivElement>(null);
	const [width, setWidth] = useState(0);
	// Before the first paint: a night sliding in is drawn at once, not after
	// a frame without its chart.
	useLayoutEffect(() => {
		const el = ref.current;
		if (!el) return;
		setWidth(Math.floor(el.getBoundingClientRect().width));
		const observer = new ResizeObserver(([entry]) =>
			setWidth(Math.floor(entry?.contentRect.width ?? 0)),
		);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);
	return [ref, width] as const;
}

const LABELS = 44;
const LANE = 28;
// Each block sits INSET inside its lane, GAP from the next, rounded.
const INSET = 3;
const GAP = 1;
const RADIUS = 5;
const AXIS = 20;

/** The night's stages on four lanes, one rounded block per stretch. */
function Hypnogram({ night, width }: { night: SleepNight; width: number }) {
	const plot = width - LABELS;
	const x = (t: number) =>
		LABELS + ((t - night.start) / (night.end - night.start)) * plot;
	// Whole pixels, so the gaps between blocks are even; a minute awake still
	// gets a visible sliver.
	const span = (s: SleepNight["stages"][number]) => {
		const left = Math.round(x(s.start));
		return [left, Math.max(Math.round(x(s.end)) - left, 2)] as const;
	};

	return (
		<svg
			width={width}
			height={LANE * stages.length + AXIS}
			role="img"
			aria-label={t("metrics.night.stages")}
		>
			{stages.map(({ stage, label }, i) => (
				<text
					key={stage}
					x={0}
					y={i * LANE + LANE / 2}
					dominantBaseline="central"
					className="fill-muted-foreground text-[11px]"
				>
					{stage === "rem" ? t("metrics.night.remShort") : label}
				</text>
			))}
			{night.stages.map((s) => {
				const [left, w] = span(s);
				// A hairline apart, so neighbours read as separate blocks.
				const width = Math.max(w - GAP, 2);
				return (
					<rect
						key={s.start}
						x={left}
						y={laneOf[s.stage] * LANE + INSET}
						width={width}
						height={LANE - 2 * INSET}
						rx={Math.min(RADIUS, width / 2)}
						fill={colour(s.stage)}
					/>
				);
			})}
			<Axis night={night} x={x} y={LANE * stages.length} />
		</svg>
	);
}

/** Bedtime to wake time, when the night came without its stages' order. */
function NoTimeline({ night }: { night: SleepNight }) {
	return (
		<div className="flex flex-1 flex-col justify-center gap-1 rounded-xl bg-muted/60 px-4 py-3">
			<span className="font-medium tabular-nums">
				{clock(night.start, night.localOffsetMs)} –{" "}
				{clock(night.end, night.localOffsetMs)}
			</span>
			<span className="text-sm text-muted-foreground">
				{t("metrics.night.noTimeline")}
			</span>
		</div>
	);
}

/** Bedtime, every second hour on the hour, and wake time. */
function Axis({
	night,
	x,
	y,
}: {
	night: SleepNight;
	x: (t: number) => number;
	y: number;
}) {
	const hour = 3_600_000;
	const ticks: number[] = [];
	for (
		let t =
			Math.ceil((night.start + night.localOffsetMs) / (2 * hour)) * 2 * hour;
		t < night.end + night.localOffsetMs;
		t += 2 * hour
	) {
		const at = t - night.localOffsetMs;
		// Leave room for the bedtime and wake time labels at either end.
		if (x(at) - x(night.start) > 40 && x(night.end) - x(at) > 40)
			ticks.push(at);
	}
	const label = (
		t: number,
		anchor: "start" | "middle" | "end",
		strong = false,
	) => (
		<text
			key={t}
			x={x(t)}
			y={y + 14}
			textAnchor={anchor}
			className={
				strong
					? "fill-foreground text-[11px] font-medium"
					: "fill-muted-foreground text-[11px]"
			}
		>
			{clock(t, night.localOffsetMs)}
		</text>
	);
	return (
		<g className="tabular-nums">
			{label(night.start, "start", true)}
			{ticks.map((t) => label(t, "middle"))}
			{label(night.end, "end", true)}
		</g>
	);
}

/** Overnight heart rate, smoothed: the raw two-minute samples are jagged. */
function HeartRate({ night, width }: { night: SleepNight; width: number }) {
	const H = 44;
	const plot = width - LABELS;
	const x = (t: number) =>
		LABELS + ((t - night.start) / (night.end - night.start)) * plot;
	const points = night.heartRate.map((p, i, all) => {
		const near = all.slice(Math.max(0, i - 3), i + 4);
		return {
			time: p.time,
			bpm: near.reduce((sum, q) => sum + q.bpm, 0) / near.length,
		};
	});
	const raw = night.heartRate.map((p) => p.bpm);
	const low = Math.min(...points.map((p) => p.bpm));
	const high = Math.max(...points.map((p) => p.bpm));
	const y = (v: number) => H - 2 - ((v - low) / (high - low || 1)) * (H - 6);
	const line = points.map((p) => `${x(p.time)},${y(p.bpm)}`).join(" L");
	const first = points[0];
	const last = points.at(-1);

	return (
		<svg
			width={width}
			height={H}
			role="img"
			aria-label={t("metrics.night.heartRate", {
				low: Math.min(...raw),
				high: Math.max(...raw),
			})}
		>
			<defs>
				<linearGradient id="sleep-hr" x1="0" x2="0" y1="0" y2="1">
					<stop offset="0" stopColor="var(--heart)" stopOpacity={0.25} />
					<stop offset="1" stopColor="var(--heart)" stopOpacity={0} />
				</linearGradient>
			</defs>
			<text
				x={0}
				y={H / 2 - 7}
				dominantBaseline="central"
				className="fill-muted-foreground text-[11px]"
			>
				{t("metrics.night.heartRateShort")}
			</text>
			<text
				x={0}
				y={H / 2 + 7}
				dominantBaseline="central"
				className="fill-foreground text-[11px] font-medium tabular-nums"
			>
				{Math.min(...raw)}–{Math.max(...raw)}
			</text>
			{first && last && (
				<path
					d={`M${x(first.time)},${H} L${line} L${x(last.time)},${H} Z`}
					fill="url(#sleep-hr)"
				/>
			)}
			<path
				d={`M${line}`}
				fill="none"
				stroke="var(--heart)"
				strokeWidth={1.5}
				strokeLinejoin="round"
			/>
		</svg>
	);
}

/** Each stage's share: one bar across, then the times. */
function Breakdown({
	seconds,
	asleep,
}: {
	seconds: Record<Stage, number>;
	asleep: number;
}) {
	const order: Stage[] = ["deep", "light", "rem", "awake"];
	const total = asleep + seconds.awake;
	return (
		<div className="flex flex-col gap-3">
			<div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
				{order.map((stage) => (
					<span
						key={stage}
						style={{
							background: colour(stage),
							flexGrow: seconds[stage] / total,
						}}
					/>
				))}
			</div>
			<dl className="grid grid-cols-2 gap-x-6 gap-y-2">
				{order.map((stage) => (
					<div key={stage} className="flex items-center gap-2">
						<span
							className="size-2.5 shrink-0 rounded-full"
							style={{ background: colour(stage) }}
						/>
						<dt className="text-sm text-muted-foreground">
							{stages[laneOf[stage]]?.label}
						</dt>
						<dd className="ml-auto font-medium tabular-nums">
							{duration(seconds[stage])}
							{stage !== "awake" && (
								<span className="ml-1.5 text-xs text-muted-foreground">
									{t("metrics.percent", {
										v: formatNumber((seconds[stage] / asleep) * 100),
									})}
								</span>
							)}
						</dd>
					</div>
				))}
			</dl>
		</div>
	);
}

/** Wall-clock time where the sleeper was, whatever this browser's zone. */
const clock = (gmt: number, offsetMs: number) =>
	formatDate(gmt + offsetMs, "time", { utc: true });

const duration = (seconds: number) => formatHours(seconds / 3600);

function quality(q: string | null) {
	return q ? t("metrics.night.qualities", { quality: q }) : "–";
}
