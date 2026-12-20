import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
	Bike,
	ChevronDown,
	Dumbbell,
	Heart,
	type LucideIcon,
	Mountain,
	Waves,
	X,
} from "lucide-react";
import { Fragment, type ReactNode, useState } from "react";
import { Bar, BarChart, type BarShapeProps, Rectangle, XAxis } from "recharts";
import {
	type Activity,
	type ActivityFilter,
	type ActivityKind,
	type ActivitySummary,
	type SummaryRange,
	summaryOptions,
	useActivities,
} from "@/api/activities.query";
import { PersonRunning } from "@/components/area-icons";
import { DeltaPill } from "@/components/metric-card";
import { NoData } from "@/components/no-data";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { type ChartConfig, ChartContainer } from "@/components/ui/chart";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
	formatDistance,
	formatDuration,
	formatPace,
	formatShortDate,
	formatStartTime,
	monthGroupLabel,
} from "@/lib/activity";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_dash/exercise")({
	component: RouteComponent,
});

const RANGES: { range: SummaryRange; short: string; long: string }[] = [
	{ range: "7d", short: "7D", long: "7 days" },
	{ range: "4w", short: "4W", long: "4 weeks" },
	{ range: "3m", short: "3M", long: "3 months" },
	{ range: "6m", short: "6M", long: "6 months" },
	{ range: "1y", short: "1Y", long: "year" },
];

/** The cards' corner (rounded-2xl), so a bar's cap matches the tiles around it. */
const CARD_RADIUS = 16;

/** Each sport's name, hue and icon: the filter, the rows and a one-sport chart. */
const SPORTS: Record<
	ActivityKind,
	{ label: string; color: string; icon: LucideIcon }
> = {
	running: {
		label: "Running",
		color: "var(--color-sport-running)",
		icon: PersonRunning,
	},
	trail_running: {
		label: "Trail running",
		color: "var(--color-sport-trail)",
		icon: Mountain,
	},
	cycling: {
		label: "Cycling",
		color: "var(--color-sport-cycling)",
		icon: Bike,
	},
	swimming: {
		label: "Swimming",
		color: "var(--color-sport-swimming)",
		icon: Waves,
	},
	strength_training: {
		label: "Strength",
		color: "var(--color-sport-strength)",
		icon: Dumbbell,
	},
};

/** The filter's order, whatever order the API lists them in. */
const SPORT_ORDER = Object.keys(SPORTS) as ActivityKind[];

/** 680 -> "11h 20m"; under an hour, "45m". */
function formatMinutes(minutes: number) {
	const m = Math.round(minutes);
	const h = Math.floor(m / 60);
	return h > 0 ? `${h}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`;
}

type MetricKey = keyof ActivitySummary["current"];

type Metric = {
	key: MetricKey;
	label: string;
	sports: ActivityKind[] | "all";
	format: (n: number, swimOnly: boolean) => string;
};

/**
 * The totals a tile can show, and the sports each means something for.
 * A tile shows when it means something for every sport picked: distance
 * for runs and rides but not lifts, elevation not for swims, sets only
 * for strength. Time and sessions always.
 */
const METRICS: Metric[] = [
	{ key: "minutes", label: "Time", sports: "all", format: formatMinutes },
	{
		key: "sessions",
		label: "Sessions",
		sports: "all",
		format: (n) => String(Math.round(n)),
	},
	{
		key: "km",
		label: "Distance",
		sports: ["running", "trail_running", "cycling", "swimming"],
		// A pool's distance is told in metres.
		format: (n, swimOnly) =>
			swimOnly
				? `${Math.round(n * 1000).toLocaleString()} m`
				: `${n.toFixed(1)} km`,
	},
	{
		key: "elevationM",
		label: "Elevation gain",
		sports: ["running", "trail_running", "cycling"],
		format: (n) => `${Math.round(n).toLocaleString()} m`,
	},
	{
		key: "sets",
		label: "Sets",
		sports: ["strength_training"],
		format: (n) => String(Math.round(n)),
	},
	{
		key: "reps",
		label: "Reps",
		sports: ["strength_training"],
		format: (n) => Math.round(n).toLocaleString(),
	},
];

function metricsFor(kinds: ActivityKind[]) {
	return METRICS.filter(
		({ sports }) => sports === "all" || kinds.every((k) => sports.includes(k)),
	);
}

/** A bucket's axis label: a weekday, a week's Monday, or a month. */
function bucketLabel(start: string, bucket: ActivitySummary["bucket"]) {
	// Parsed as UTC so the date never slips back a day behind GMT.
	const date = new Date(`${start}T00:00:00Z`);
	const options: Intl.DateTimeFormatOptions =
		bucket === "day"
			? { weekday: "short" }
			: bucket === "week"
				? { month: "short", day: "numeric" }
				: { month: "short" };
	return date.toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
}

/** A bucket's last day, `YYYY-MM-DD`, for the list's date window. */
function bucketEnd(start: string, bucket: ActivitySummary["bucket"]) {
	const d = new Date(`${start}T00:00:00Z`);
	if (bucket === "week") d.setUTCDate(d.getUTCDate() + 6);
	if (bucket === "month") d.setUTCMonth(d.getUTCMonth() + 1, 0);
	return d.toISOString().slice(0, 10);
}

/** "Dec 7 – Dec 13", or one day, for the list's chip. */
function daysLabel(start: string, end: string) {
	const short = (iso: string) =>
		new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
			month: "short",
			day: "numeric",
			timeZone: "UTC",
		});
	return start === end ? short(start) : `${short(start)} – ${short(end)}`;
}

/**
 * The page's one filter: which sports. Every sport the member has done,
 * all picked to begin with; the last one can't be removed, since a page of
 * no sports has nothing to say.
 */
function SportFilter({
	sports,
	value,
	onChange,
}: {
	sports: ActivityKind[];
	value: ActivityKind[];
	onChange: (kinds: ActivityKind[]) => void;
}) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				aria-label="Sports"
				className="flex h-8 items-center gap-1.5 rounded-lg border bg-muted/50 px-2.5 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
			>
				{sportsLabel(value)}
				<ChevronDown aria-hidden className="size-4 text-muted-foreground" />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-auto">
				{sports.map((kind) => {
					const Icon = SPORTS[kind].icon;
					const checked = value.includes(kind);
					return (
						<DropdownMenuCheckboxItem
							key={kind}
							checked={checked}
							disabled={checked && value.length === 1}
							onCheckedChange={(on) =>
								onChange(
									on ? [...value, kind] : value.filter((k) => k !== kind),
								)
							}
						>
							<Icon
								aria-hidden
								className="size-4"
								style={{ color: SPORTS[kind].color }}
							/>
							{SPORTS[kind].label}
						</DropdownMenuCheckboxItem>
					);
				})}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** "Running", "Running and Swimming", then "3 activities selected". */
function sportsLabel(kinds: ActivityKind[]) {
	const [a, b] = kinds;
	if (kinds.length > 2 || !a) return `${kinds.length} activities selected`;
	return b ? `${SPORTS[a].label} and ${SPORTS[b].label}` : SPORTS[a].label;
}

/**
 * One total, how it moved against the period before, and the switch for
 * what the chart below draws: picking a tile charts that total.
 */
function StatTile({
	label,
	value,
	previous,
	format,
	period,
	selected,
	onSelect,
}: {
	label: string;
	value: number;
	previous: number;
	format: (n: number) => string;
	period: string;
	selected: boolean;
	onSelect: () => void;
}) {
	return (
		<button
			type="button"
			aria-pressed={selected}
			onClick={onSelect}
			className={cn(
				"rounded-2xl bg-card p-4 text-left ring-1 ring-foreground/10 transition-shadow hover:ring-foreground/25",
				selected && "ring-2 ring-primary hover:ring-primary",
			)}
		>
			<span className="block text-xs font-medium text-muted-foreground">
				{label}
			</span>
			<span className="mt-1 block text-2xl font-semibold tabular-nums tracking-tight">
				{format(value)}
			</span>
			<span className="mt-2 flex">
				<DeltaPill diff={value - previous} format={format} />
				{/* Seen, the pill is enough; heard, it needs what it's against. */}
				<span className="sr-only">vs the previous {period}</span>
			</span>
		</button>
	);
}

/**
 * One total over the period, a bar per day, week or month, stacked by sport
 * in each sport's colour. The headline is the period's total until a bar is
 * hovered, then that bar's; picking a bar narrows the list below to its days.
 */
function TrendChart({
	summary,
	metric,
	format,
	sports,
	period,
	picked,
	onPick,
}: {
	summary: ActivitySummary;
	metric: Metric;
	format: (n: number) => string;
	/** The sports on the page, in stacking order (first at the bottom). */
	sports: ActivityKind[];
	period: string;
	picked: string | undefined;
	onPick: (start: string | undefined) => void;
}) {
	const [hovered, setHovered] = useState<number | undefined>(undefined);
	const data = summary.buckets.map((b) => {
		const bySport = Object.fromEntries(
			sports.map((k) => [k, b.bySport[k]?.[metric.key] ?? 0]),
		);
		return {
			bySport,
			start: b.start,
			label: bucketLabel(b.start, summary.bucket),
			value: b[metric.key],
			top: sports.findLast((k) => (bySport[k] ?? 0) > 0),
		};
	});
	const shown = hovered === undefined ? undefined : data[hovered];
	const config = Object.fromEntries(
		sports.map((k) => [k, { label: SPORTS[k].label, color: SPORTS[k].color }]),
	) satisfies ChartConfig;
	// Sports with nothing in the period don't need a key.
	const present = sports.filter((k) =>
		summary.buckets.some((b) => (b.bySport[k]?.[metric.key] ?? 0) > 0),
	);

	return (
		<Card className="gap-4">
			<CardContent className="flex flex-col gap-4">
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div aria-live="polite">
						<p className="text-xs font-medium text-muted-foreground">
							{metric.label} ·{" "}
							{shown
								? summary.bucket === "week"
									? `Week of ${shown.label}`
									: shown.label
								: `Last ${period}`}
						</p>
						<p className="mt-1 font-display text-4xl font-semibold tabular-nums tracking-[-0.01em]">
							{format(shown ? shown.value : summary.current[metric.key])}
						</p>
					</div>
					{present.length > 1 && (
						<ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
							{present.map((k) => (
								<li key={k} className="flex items-center gap-1.5">
									<span
										aria-hidden
										className="size-2 rounded-full"
										style={{ background: SPORTS[k].color }}
									/>
									{SPORTS[k].label}
									{shown && (
										<span className="tabular-nums text-foreground">
											{format(shown.bySport[k] ?? 0)}
										</span>
									)}
								</li>
							))}
						</ul>
					)}
				</div>
				<ChartContainer config={config} className="h-[220px] w-full">
					<BarChart
						// recharts stacks bars in the order they mount, so a sport
						// ticked back on would land on top; a fresh chart per set of
						// sports keeps the stack in `sports` order, matching `top`.
						key={sports.join()}
						data={data}
						accessibilityLayer
						onMouseMove={(state) => {
							const i = state.activeTooltipIndex;
							setHovered(i === undefined || i === null ? undefined : Number(i));
						}}
						onMouseLeave={() => setHovered(undefined)}
					>
						<XAxis
							dataKey="label"
							tickLine={false}
							axisLine={false}
							tickMargin={8}
							minTickGap={12}
						/>
						{sports.map((k) => (
							<Bar
								key={k}
								dataKey={(d: (typeof data)[number]) => d.bySport[k] ?? 0}
								stackId="sports"
								fill={`var(--color-${k})`}
								className="cursor-pointer"
								onClick={(_, i) => {
									const start = data[i]?.start;
									onPick(start === picked ? undefined : start);
								}}
								shape={(props: BarShapeProps) => {
									const d = data[props.index];
									return (
										<Rectangle
											{...props}
											// Only the top segment gets the rounded corners.
											radius={
												d?.top === k ? [CARD_RADIUS, CARD_RADIUS, 0, 0] : 0
											}
											// With a bar picked, the rest step back.
											fillOpacity={picked && picked !== d?.start ? 0.35 : 1}
										/>
									);
								}}
							/>
						))}
					</BarChart>
				</ChartContainer>
			</CardContent>
		</Card>
	);
}

function Overview({
	kinds,
	selected,
	picked,
	onPick,
	filter,
}: {
	/** The sport filter, shown beside the period. */
	filter: ReactNode;
	/** The API's filter: undefined for every sport. */
	kinds: ActivityKind[] | undefined;
	/** The sports on the page, all of them when `kinds` is undefined. */
	selected: ActivityKind[];
	picked: string | undefined;
	onPick: (start: string | undefined, end: string | undefined) => void;
}) {
	const [range, setRange] = useState<SummaryRange>("4w");
	const [metricKey, setMetricKey] = useState<MetricKey>("minutes");
	const { data: summary } = useQuery(summaryOptions(range, kinds));
	const period = RANGES.find((r) => r.range === range)?.long ?? range;

	const available = metricsFor(selected);
	// The chosen total may not apply to the sports now picked (distance,
	// once only strength is left): fall back to time.
	const metric = available.find((m) => m.key === metricKey) ?? available[0];
	const swimOnly = selected.length === 1 && selected[0] === "swimming";

	return (
		<section className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 className="font-display text-3xl font-semibold tracking-[-0.01em]">
					Overview
				</h2>
				<div className="flex flex-wrap items-center gap-2">
					{filter}
					<fieldset
						aria-label="Period"
						className="flex gap-0.5 rounded-lg border bg-muted/50 p-0.5"
					>
						{RANGES.map((r) => (
							<Button
								key={r.range}
								size="sm"
								variant={range === r.range ? "default" : "ghost"}
								aria-pressed={range === r.range}
								aria-label={`Last ${r.long}`}
								className="h-7 px-2.5"
								onClick={() => {
									setRange(r.range);
									onPick(undefined, undefined);
								}}
							>
								{r.short}
							</Button>
						))}
					</fieldset>
				</div>
			</div>
			<div className="grid grid-cols-2 gap-3 lg:auto-cols-fr lg:grid-flow-col">
				{summary
					? available.map((m) => (
							<StatTile
								key={m.key}
								label={m.label}
								value={summary.current[m.key]}
								previous={summary.previous[m.key]}
								format={(n) => m.format(n, swimOnly)}
								period={period}
								selected={m.key === metric?.key}
								onSelect={() => setMetricKey(m.key)}
							/>
						))
					: Array.from({ length: 4 }, (_, i) => (
							<Skeleton key={i} className="h-[106px] rounded-2xl" />
						))}
			</div>
			{summary && metric ? (
				<TrendChart
					summary={summary}
					metric={metric}
					format={(n) => metric.format(n, swimOnly)}
					sports={selected}
					period={period}
					picked={picked}
					onPick={(start) =>
						onPick(start, start && bucketEnd(start, summary.bucket))
					}
				/>
			) : (
				<Skeleton className="h-[320px] rounded-2xl" />
			)}
		</section>
	);
}

/**
 * The route's shape, drawn to fit a square. Longitude is narrowed by the
 * latitude's cosine so a loop near the poles isn't stretched sideways.
 */
function RouteThumb({
	points,
	color,
}: {
	points: [number, number][];
	color: string;
}) {
	const lat0 = ((points[0]?.[0] ?? 0) * Math.PI) / 180;
	const xy = points.map(([lat, lon]) => [lon * Math.cos(lat0), -lat] as const);
	const xs = xy.map(([x]) => x);
	const ys = xy.map(([, y]) => y);
	const [minX, maxX, minY, maxY] = [
		Math.min(...xs),
		Math.max(...xs),
		Math.min(...ys),
		Math.max(...ys),
	];
	const span = Math.max(maxX - minX, maxY - minY) || 1;
	// Centred in a 40-unit box with a 4-unit margin.
	const fit = (v: number, min: number, max: number) =>
		4 + ((v - min + (span - (max - min)) / 2) / span) * 32;
	const path = xy
		.map(([x, y]) => `${fit(x, minX, maxX)},${fit(y, minY, maxY)}`)
		.join(" ");
	return (
		<svg viewBox="0 0 40 40" aria-hidden className="size-full">
			<polyline
				points={path}
				fill="none"
				stroke={color}
				strokeWidth={2.5}
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

/** A ride's speed, "28.4 km/h". */
function formatSpeed(metresPerSecond: number) {
	return `${(metresPerSecond * 3.6).toFixed(1)} km/h`;
}

/** A swim's pace per 100 m, "1:52 /100m". */
function formatSwimPace(metresPerSecond: number) {
	const s = Math.round(100 / metresPerSecond);
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} /100m`;
}

/** The row's two stats, in each sport's own terms. */
function rowStats(activity: Activity): [string | null, string | null] {
	const m = activity.metrics;
	const d = activity.distanceM;
	const speed = d && activity.durationS ? d / activity.durationS : null;
	if (m?.kind === "strength_training")
		return [
			m.totalSets === null ? null : `${m.totalSets} sets`,
			m.totalReps === null ? null : `${m.totalReps} reps`,
		];
	if (m?.kind === "cycling")
		return [d ? formatDistance(d) : null, speed ? formatSpeed(speed) : null];
	if (m?.kind === "swimming")
		return [
			d ? `${Math.round(d).toLocaleString()} m` : null,
			speed ? formatSwimPace(speed) : null,
		];
	return [d ? formatDistance(d) : null, speed ? formatPace(speed) : null];
}

const STAT_HEADERS: Record<ActivityKind, [string, string]> = {
	running: ["Distance", "Pace"],
	trail_running: ["Distance", "Pace"],
	cycling: ["Distance", "Speed"],
	swimming: ["Distance", "Pace"],
	strength_training: ["Sets", "Reps"],
};

function ActivityRow({ activity }: { activity: Activity }) {
	const metrics = activity.metrics;
	const sport = metrics ? SPORTS[metrics.kind] : undefined;
	const Icon = sport?.icon ?? PersonRunning;
	const color = sport?.color ?? "var(--color-muted-foreground)";
	const route = activity.routePreview;
	const stats = rowStats(activity);
	const elevation =
		metrics && "elevationGainM" in metrics ? metrics.elevationGainM : null;
	const place =
		metrics && "locationName" in metrics ? metrics.locationName : null;

	return (
		<Link
			to="/exercise/$activityId"
			params={{ activityId: activity.id }}
			className="flex items-center gap-3 border-b px-4 py-3 text-sm transition-colors last:border-0 hover:bg-muted/50"
		>
			{/* The route when there is one to draw, the sport's icon otherwise;
			    either way in the sport's hue, and never the only cue: the
			    name and the stats say the same in words. */}
			<span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted/60">
				{route && route.length > 1 ? (
					<RouteThumb points={route} color={color} />
				) : (
					<Icon aria-hidden className="size-5" style={{ color }} />
				)}
			</span>
			<span className="min-w-0 flex-1">
				<span className="block truncate font-medium">
					{activity.name ?? "Untitled"}
				</span>
				<span className="block truncate text-xs text-muted-foreground tabular-nums">
					{formatShortDate(activity.startTimeLocal)} ·{" "}
					{formatStartTime(activity.startTimeLocal)}
					{place ? ` · ${place}` : ""}
				</span>
			</span>
			<span className="hidden items-center gap-4 text-muted-foreground tabular-nums md:flex">
				<span className="w-24 text-right">{stats[0] ?? "--"}</span>
				<span className="w-24 text-right">{stats[1] ?? "--"}</span>
				<span className="flex w-16 items-center justify-end gap-1">
					{metrics?.averageHr ? (
						<>
							<Heart aria-hidden className="size-3" />
							<span>
								{Math.round(metrics.averageHr)}
								<span className="sr-only"> bpm average</span>
							</span>
						</>
					) : (
						"--"
					)}
				</span>
				<span className="hidden w-16 text-right lg:block">
					{elevation ? (
						<>
							↑ {Math.round(elevation)} m
							<span className="sr-only"> climbed</span>
						</>
					) : (
						"--"
					)}
				</span>
			</span>
			<span className="text-right tabular-nums">
				<span className="block font-medium">
					{formatDuration(activity.durationS)}
				</span>
				{/* Phones have no room for the stat columns: the main one sits
				    under the time instead. */}
				<span className="block text-xs text-muted-foreground md:hidden">
					{stats[0] ?? ""}
				</span>
			</span>
		</Link>
	);
}

const PAGE_SIZE = 25;

function AllActivities({
	filter,
	onShowAllDays,
}: {
	filter: ActivityFilter;
	onShowAllDays: () => void;
}) {
	const [limit, setLimit] = useState(PAGE_SIZE);
	const { activities, total, isLoading } = useActivities(
		limit,
		0,
		undefined,
		filter,
	);
	// One sport picked: its own column names. Several: the columns change
	// meaning row to row, so they go unnamed.
	const only = filter.kinds?.length === 1 ? filter.kinds[0] : undefined;
	const [first, second] = only ? STAT_HEADERS[only] : ["", ""];

	// Group headers are emitted inline while walking the sorted list, so the
	// rows keep their single flat order and only break where the month does.
	let lastGroup: string | null = null;

	return (
		<section className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex items-baseline gap-2">
					<h2 className="font-display text-3xl font-semibold tracking-[-0.01em]">
						All activities
					</h2>
					{!isLoading && (
						<span className="text-sm text-muted-foreground tabular-nums">
							{total}
						</span>
					)}
				</div>
				{filter.startDate && filter.endDate && (
					<Button variant="outline" size="sm" onClick={onShowAllDays}>
						{daysLabel(filter.startDate, filter.endDate)}
						<X aria-hidden />
						<span className="sr-only">Show every date</span>
					</Button>
				)}
			</div>
			<Card className="gap-0 overflow-hidden py-0">
				{isLoading ? (
					<CardContent className="space-y-2 p-4">
						{Array.from({ length: 6 }).map((_, i) => (
							<Skeleton key={i} className="h-11 w-full" />
						))}
					</CardContent>
				) : activities.length === 0 ? (
					<p className="p-6 text-center text-sm text-muted-foreground">
						Nothing on these days for these sports.
					</p>
				) : (
					<>
						<div className="hidden items-center gap-3 border-b bg-muted/30 px-4 py-2 text-xs font-medium text-muted-foreground md:flex">
							<span className="w-11 shrink-0" />
							<span className="flex-1">Activity</span>
							<span className="flex gap-4">
								<span className="w-24 text-right">{first}</span>
								<span className="w-24 text-right">{second}</span>
								<span className="w-16 text-right">Avg HR</span>
								<span className="hidden w-16 text-right lg:block">Climb</span>
							</span>
							<span className="w-16 text-right">Time</span>
						</div>
						{activities.map((activity) => {
							const group = monthGroupLabel(activity.startTimeLocal);
							const showHeader = group !== lastGroup;
							lastGroup = group;
							return (
								<Fragment key={activity.id}>
									{showHeader && (
										<div className="border-b bg-muted/30 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
											{group}
										</div>
									)}
									<ActivityRow activity={activity} />
								</Fragment>
							);
						})}
					</>
				)}
			</Card>
			{activities.length < total && (
				<div className="flex justify-center">
					<Button
						variant="outline"
						onClick={() => setLimit((l) => l + PAGE_SIZE)}
					>
						Show more
					</Button>
				</div>
			)}
		</section>
	);
}

function RouteComponent() {
	// No activity at all: one page-sized way out instead of an empty chart
	// and an empty table.
	const { total, isLoading } = useActivities(1, 0);
	// Every sport the member has done; any period's summary lists them all.
	const { data: everything } = useQuery(summaryOptions("7d"));
	// Undefined: every sport, the default.
	const [picked, setPicked] = useState<ActivityKind[] | undefined>(undefined);
	// A bar picked in the chart narrows the list to its days.
	const [days, setDays] = useState<{ start: string; end: string }>();

	if (!isLoading && total === 0)
		return (
			<NoData
				icon={PersonRunning}
				title="No exercise yet"
				className="min-h-[60svh]"
			>
				Get started by connecting an integration in Profile.
			</NoData>
		);

	const sports = SPORT_ORDER.filter((k) =>
		(everything?.sports ?? []).includes(k),
	);
	const kinds = picked && picked.length < sports.length ? picked : undefined;

	return (
		<div className="flex flex-col gap-10">
			{/* The shell's page title is off here: the two sections are the
			    headers. The page keeps a name for screen readers. */}
			<h1 className="sr-only">Exercise</h1>
			<Overview
				filter={
					// One sport needs no filter.
					sports.length > 1 && (
						<SportFilter
							sports={sports}
							value={picked ?? sports}
							onChange={(next) => {
								setPicked(SPORT_ORDER.filter((k) => next.includes(k)));
								setDays(undefined);
							}}
						/>
					)
				}
				kinds={kinds}
				selected={kinds ?? sports}
				picked={days?.start}
				onPick={(start, end) =>
					setDays(start && end ? { start, end } : undefined)
				}
			/>
			<AllActivities
				filter={{ kinds, startDate: days?.start, endDate: days?.end }}
				onShowAllDays={() => setDays(undefined)}
			/>
		</div>
	);
}
