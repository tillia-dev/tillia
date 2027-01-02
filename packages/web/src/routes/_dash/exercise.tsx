import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronDown, Heart, X } from "lucide-react";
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
import { FitnessChart } from "@/components/fitness-chart";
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
import { t } from "@/i18n";
import { formatDate, formatHours, formatNumber } from "@/i18n/format";
import {
	formatDuration,
	formatShortDate,
	formatStartTime,
	monthGroupLabel,
} from "@/lib/activity";
import {
	formatSportDistance,
	formatSportSpeed,
	SPORT_ORDER,
	SPORTS,
	sportName,
} from "@/lib/sports";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_dash/exercise")({
	component: RouteComponent,
});

/** Each period's key among the messages, in the order of the buttons. */
const RANGES = {
	"7d": "d7",
	"4w": "w4",
	"3m": "m3",
	"6m": "m6",
	"1y": "y1",
} as const satisfies Record<SummaryRange, string>;

/** The cards' corner (rounded-2xl), so a bar's cap matches the tiles around it. */
const CARD_RADIUS = 16;

/** 680 -> "11h 20m"; under an hour, "45m". */
const formatMinutes = (minutes: number) => formatHours(minutes / 60);

const metres = (n: number) =>
	t("exercise.quantity", { value: formatNumber(n), unit: "m" });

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
	{
		key: "minutes",
		get label() {
			return t("exercise.time");
		},
		sports: "all",
		format: formatMinutes,
	},
	{
		key: "sessions",
		get label() {
			return t("exercise.page.sessions");
		},
		sports: "all",
		format: (n) => formatNumber(n),
	},
	{
		key: "km",
		get label() {
			return t("exercise.distance");
		},
		// Walks and "other" count too: totals treat a missing distance as zero,
		// and without them one yoga session would remove a runner's Distance.
		sports: [
			"running",
			"trail_running",
			"cycling",
			"swimming",
			"walking",
			"other",
		],
		// A pool's distance is told in metres.
		format: (n, swimOnly) =>
			swimOnly
				? metres(n * 1000)
				: t("exercise.quantity", { value: formatNumber(n, 1), unit: "km" }),
	},
	{
		key: "elevationM",
		get label() {
			return t("exercise.page.elevationGain");
		},
		sports: ["running", "trail_running", "cycling", "walking", "other"],
		format: metres,
	},
	{
		key: "sets",
		get label() {
			return t("exercise.sets");
		},
		sports: ["strength_training"],
		format: (n) => formatNumber(n),
	},
	{
		key: "reps",
		get label() {
			return t("exercise.reps");
		},
		sports: ["strength_training"],
		format: (n) => formatNumber(n),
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
	const style =
		bucket === "day" ? "weekday" : bucket === "week" ? "dayMonth" : "month";
	return formatDate(date, style, { utc: true });
}

/** A bucket's last day, `YYYY-MM-DD`, for the list's date window. */
function bucketEnd(start: string, bucket: ActivitySummary["bucket"]) {
	const d = new Date(`${start}T00:00:00Z`);
	if (bucket === "week") d.setUTCDate(d.getUTCDate() + 6);
	if (bucket === "month") d.setUTCMonth(d.getUTCMonth() + 1, 0);
	return d.toISOString().slice(0, 10);
}

/** "7 Dec – 13 Dec", or one day, for the list's chip. */
function daysLabel(start: string, end: string) {
	const short = (iso: string) =>
		formatDate(new Date(`${iso}T00:00:00Z`), "dayMonth", { utc: true });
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
				aria-label={t("exercise.page.sportsFilter")}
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
	if (kinds.length > 2 || !a)
		return t("exercise.page.sportsSelected", { n: kinds.length });
	return b
		? t("exercise.page.twoSports", {
				a: SPORTS[a].label,
				b: SPORTS[b].label,
			})
		: SPORTS[a].label;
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
	comparedWith,
	selected,
	onSelect,
}: {
	label: string;
	value: number;
	previous: number;
	format: (n: number) => string;
	/** What the change is against: "vs the previous 4 weeks". */
	comparedWith: string;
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
				<span className="sr-only">{comparedWith}</span>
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
	/** "Last 4 weeks". */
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
							{`${metric.label} · ${
								shown
									? summary.bucket === "week"
										? t("exercise.page.weekOf", { date: shown.label })
										: shown.label
									: period
							}`}
						</p>
						<p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">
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

	const available = metricsFor(selected);
	// The chosen total may not apply to the sports now picked (distance,
	// once only strength is left): fall back to time.
	const metric = available.find((m) => m.key === metricKey) ?? available[0];
	const swimOnly = selected.length === 1 && selected[0] === "swimming";

	return (
		<section className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 className="title-page">{t("exercise.page.overview")}</h2>
				<div className="flex flex-wrap items-center gap-2">
					{filter}
					<fieldset
						aria-label={t("exercise.page.period")}
						className="flex gap-0.5 rounded-lg border bg-muted/50 p-0.5"
					>
						{(Object.keys(RANGES) as SummaryRange[]).map((r) => (
							<Button
								key={r}
								size="sm"
								variant={range === r ? "default" : "ghost"}
								aria-pressed={range === r}
								aria-label={t(`exercise.ranges.${RANGES[r]}.last`)}
								className="h-7 px-2.5"
								onClick={() => {
									setRange(r);
									onPick(undefined, undefined);
								}}
							>
								{t(`exercise.ranges.${RANGES[r]}.short`)}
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
								comparedWith={t(`exercise.ranges.${RANGES[range]}.previous`)}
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
					period={t(`exercise.ranges.${RANGES[range]}.last`)}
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
		<svg viewBox="0 0 40 40" aria-hidden className="size-7">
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

/** The row's two stats, in each sport's own terms. */
function rowStats(activity: Activity): [string | null, string | null] {
	const m = activity.metrics;
	const d = activity.distanceM;
	const speed = d && activity.durationS ? d / activity.durationS : null;
	if (m?.kind === "strength_training")
		return [
			m.totalSets === null
				? null
				: t("exercise.page.setCount", { n: m.totalSets }),
			m.totalReps === null
				? null
				: t("exercise.page.repCount", { n: m.totalReps }),
		];
	const kind = m?.kind ?? "running";
	return [
		d ? formatSportDistance(kind, d) : null,
		d && speed ? formatSportSpeed(kind, speed) : null,
	];
}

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
	// These two cover many sports, so the row says which one it was.
	const typeName =
		metrics?.kind === "walking" || metrics?.kind === "other"
			? `${sportName(activity.typeKey)} · `
			: "";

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
					{activity.name ?? t("exercise.untitled")}
				</span>
				<span className="block truncate text-xs text-muted-foreground tabular-nums">
					{typeName}
					{`${formatShortDate(activity.startTimeLocal)} · ${formatStartTime(activity.startTimeLocal)}`}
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
								{t.rich("exercise.page.averageHr", {
									hr: formatNumber(metrics.averageHr),
									sr: (chunks) => <span className="sr-only">{chunks}</span>,
								})}
							</span>
						</>
					) : (
						"--"
					)}
				</span>
				<span className="hidden w-16 text-right lg:block">
					{elevation
						? t.rich("exercise.page.climbed", {
								height: metres(elevation),
								sr: (chunks) => <span className="sr-only">{chunks}</span>,
							})
						: "--"}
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
	// Group headers are emitted inline while walking the sorted list, so the
	// rows keep their single flat order and only break where the month does.
	let lastGroup: string | null = null;

	return (
		<section className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex items-baseline gap-2">
					<h2 className="title-section">{t("exercise.allActivities")}</h2>
					{!isLoading && (
						<span className="text-sm text-muted-foreground tabular-nums">
							{formatNumber(total)}
						</span>
					)}
				</div>
				{filter.startDate && filter.endDate && (
					<Button variant="outline" size="sm" onClick={onShowAllDays}>
						{daysLabel(filter.startDate, filter.endDate)}
						<X aria-hidden />
						<span className="sr-only">{t("exercise.page.showEveryDate")}</span>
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
						{t("exercise.page.noneHere")}
					</p>
				) : (
					<>
						{/* No column headings: the columns mean different things
						    row to row (km and pace, sets and reps), and every
						    value carries its own unit or icon. */}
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
						{t("exercise.page.showMore")}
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
				title={t("exercise.page.emptyTitle")}
				className="min-h-[60svh]"
			>
				{t("exercise.page.empty")}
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
			<h1 className="sr-only">{t("exercise.page.title")}</h1>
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
			<FitnessChart />
			<AllActivities
				filter={{ kinds, startDate: days?.start, endDate: days?.end }}
				onShowAllDays={() => setDays(undefined)}
			/>
		</div>
	);
}
