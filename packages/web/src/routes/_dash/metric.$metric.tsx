import { useQueries, useQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import {
	differenceInCalendarDays,
	format,
	isSameYear,
	parseISO,
	startOfDay,
	startOfMonth,
	startOfWeek,
	subDays,
	subMonths,
	subWeeks,
} from "date-fns";
import { memo, type ReactNode, useEffect, useState } from "react";
import {
	Area,
	Bar,
	CartesianGrid,
	Cell,
	ComposedChart,
	Line,
	XAxis,
	YAxis,
} from "recharts";
import { useSleepDates, useSleepNight } from "@/api/sleep.query";
import { trendsOptions, typesOptions } from "@/api/trends.query";
import { BackButton } from "@/components/back-button";
import { BodyBiomarkers } from "@/components/body-biomarkers";
import { areaColor } from "@/components/metric-card";
import { SleepNightCard } from "@/components/sleep-night";
import { Stepper } from "@/components/stepper";
import { Button } from "@/components/ui/button";
import {
	Carousel,
	type CarouselApi,
	CarouselContent,
	CarouselItem,
} from "@/components/ui/carousel";
import {
	type ChartConfig,
	ChartContainer,
	ChartTooltip,
} from "@/components/ui/chart";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { t } from "@/i18n";
import { formatDate, formatShort } from "@/i18n/format";
import {
	type Metric,
	type MetricKey,
	metrics,
	type Reading,
	rawMetric,
	readings,
} from "@/lib/metrics";
import { niceTicks } from "@/lib/ticks";
import { avg, group, type Row, withGaps } from "@/lib/trend";
import { cn } from "@/lib/utils";

// Garmin's periods, plus a year for what is measured rarely.
const ranges = {
	"4w": (d: Date, n: number) => subWeeks(d, 4 * n),
	"12w": (d: Date, n: number) => subWeeks(d, 12 * n),
	"6m": (d: Date, n: number) => subMonths(d, 6 * n),
	"1y": (d: Date, n: number) => subMonths(d, 12 * n),
};
type Range = keyof typeof ranges;

// `night`: the Sleep page's night (YYYY-MM-DD), apart from the period.
type Search = { range?: Range; back?: number; night?: string };

export const Route = createFileRoute("/_dash/metric/$metric")({
	validateSearch: (search: Record<string, unknown>): Search => ({
		range:
			(search.range as string) in ranges ? (search.range as Range) : undefined,
		back: Number(search.back) > 0 ? Math.floor(Number(search.back)) : undefined,
		night: /^\d{4}-\d{2}-\d{2}$/.test(String(search.night))
			? String(search.night)
			: undefined,
	}),
	// A registry key, or a raw stored type (snake_case) from All data.
	beforeLoad: ({ params }) => {
		if (!(params.metric in metrics) && !/^[a-z0-9_]+$/.test(params.metric))
			throw notFound();
	},
	component: RouteComponent,
});

function RouteComponent() {
	const { metric: key } = Route.useParams();
	const { data: types, isPending } = useQuery(typesOptions);
	const raw = types?.find((d) => d.type === key);
	const metric: Metric | undefined =
		key in metrics ? metrics[key as MetricKey] : raw && rawMetric(raw, types);
	if (!metric)
		return isPending ? (
			<Skeleton className="h-96 w-full rounded-3xl" />
		) : (
			<p className="text-sm text-muted-foreground">
				{t("metrics.page.nothing")}
			</p>
		);
	return <MetricPage metricKey={key} metric={metric} />;
}

function MetricPage({
	metricKey: key,
	metric,
}: {
	metricKey: string;
	metric: Metric;
}) {
	const { range = "4w", back = 0, night: nightDate } = Route.useSearch();
	const navigate = Route.useNavigate();
	// Shares its cache with the night card below.
	const { data: night } = useSleepNight(nightDate, key === "sleep");
	const { data: dates } = useSleepDates(key === "sleep");
	// The night a swipe is landing on, ahead of the URL: the strip sets it as
	// the slide is picked, the URL follows once it comes to rest.
	const [live, setLive] = useState<string>();
	const shownDate = live ?? night?.date;
	const shownIndex = dates && shownDate ? dates.indexOf(shownDate) : -1;
	// Sleep's top row steps through nights; the trends' period sits by the tabs.
	// Sleep only, checked by name: a disabled query still hands back what
	// the cache holds, so the nights seen on Sleep would otherwise show here.
	const nightInTop =
		key === "sleep" && !!dates && !!shownDate && shownIndex >= 0;

	// `back` periods ago: 0 ends today, 1 is the period before it, and so on.
	const end = ranges[range](new Date(), back);
	const start = subDays(ranges[range](end, 1), -1);
	const startDate = format(start, "yyyy-MM-dd");
	const endDate = format(end, "yyyy-MM-dd");

	const period = (
		<Stepper
			label={periodLabel(range, start, end)}
			earlier={t("metrics.page.earlier")}
			later={t("metrics.page.later")}
			wide
			// Replacing, like every change of what this page shows: Back leaves
			// the page rather than stepping through periods.
			onEarlier={() =>
				navigate({
					search: (s) => ({ ...s, back: back + 1 }),
					replace: true,
				})
			}
			onLater={
				back === 0
					? undefined
					: () =>
							navigate({
								search: (s) => ({ ...s, back: back - 1 || undefined }),
								replace: true,
							})
			}
		/>
	);
	// An empty period points at the latest reading: the period holding it.
	const { data: types } = useQuery(typesOptions);
	const last = types?.find((d) => d.type === metric.entity)?.last;
	const showLast = () => {
		if (!last) return;
		const day = parseISO(last);
		let n = 0;
		while (
			n < 100 &&
			subDays(ranges[range](ranges[range](new Date(), n), 1), -1) > day
		)
			n++;
		navigate({
			search: (s) => ({ ...s, back: n || undefined }),
			replace: true,
		});
	};
	const goNight = (to: string | undefined) => {
		if (!to) return;
		setLive(to);
		navigate({ search: (s) => ({ ...s, night: to }), replace: true });
	};

	return (
		<div className="flex flex-col gap-6" style={areaColor(metric)}>
			{/* One compact row: back, what this is, and on Sleep, the night it
			    shows, steppable. Under it, what the main number is. */}
			<div className="flex flex-col gap-1">
				<div className="flex items-center gap-3">
					<BackButton compact />
					<h2 className="line-clamp-2 min-w-0 flex-1 title-page">
						{metric.title}
					</h2>
					{nightInTop && dates && shownDate ? (
						<Stepper
							label={formatDate(parseISO(shownDate), "weekdayDayMonth")}
							earlier={t("metrics.page.nightBefore")}
							later={t("metrics.page.nightAfter")}
							onEarlier={
								shownIndex > 0
									? () => goNight(dates[shownIndex - 1])
									: undefined
							}
							onLater={
								shownIndex < dates.length - 1
									? () => goNight(dates[shownIndex + 1])
									: undefined
							}
						/>
					) : null}
				</div>
			</div>

			{key === "sleep" && <Nights onLive={setLive} />}

			{/* On Sleep, the trends below follow the night above under their
			    own heading; elsewhere they are the page. */}
			{nightInTop && (
				<h3 className="-mb-2 title-section">{t("metrics.page.moreData")}</h3>
			)}
			{/* The periods as one segmented control, the width of the page. */}
			<ToggleGroup
				value={[range]}
				onValueChange={([v]) =>
					v &&
					navigate({
						search: (s) => ({ ...s, range: v as Range, back: undefined }),
						replace: true,
					})
				}
				spacing={1}
				className="w-full rounded-full bg-muted p-1"
			>
				{(Object.keys(ranges) as Range[]).map((r) => (
					<ToggleGroupItem
						key={r}
						value={r}
						className="h-8 flex-1 rounded-full px-0 hover:bg-transparent aria-pressed:bg-card dark:aria-pressed:bg-foreground/15 aria-pressed:shadow-sm"
					>
						{t(`metrics.page.ranges.${r}`)}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			{/* Which period of them, for every chart below. */}
			<div className="-mt-2">{period}</div>

			<Trend
				metric={metric}
				entity={metric.entity}
				// Named only where another trend follows, to tell them apart.
				label={metric.also ? (metric.label ?? metric.title) : undefined}
				format={metric.format}
				unit={metric.unit}
				range={range}
				startDate={startDate}
				endDate={endDate}
				last={last}
				onShowLast={showLast}
				main
			/>
			{metric.also?.map((a) => (
				<Trend
					key={a.entity}
					metric={metric}
					entity={a.entity}
					label={a.label}
					format={a.format}
					unit=""
					range={range}
					startDate={startDate}
					endDate={endDate}
				/>
			))}
			{key === "body-composition" && <BodyBiomarkers />}
		</div>
	);
}

/** Every recorded night in one strip, oldest left, on the URL's night.
 *  While a swipe slides, only `onLive` (the top row's date) changes; the URL
 *  and the slides drawn catch up once it rests, so nothing heavier renders
 *  mid-slide. The arrows up there move the strip. */
const Nights = memo(function Nights({
	onLive,
}: {
	onLive: (date: string) => void;
}) {
	const { night: param } = Route.useSearch();
	const navigate = Route.useNavigate();
	const { data: dates } = useSleepDates();
	const { data: shown, isPending } = useSleepNight(param);
	const [api, setApi] = useState<CarouselApi>();
	const index = dates && shown ? dates.indexOf(shown.date) : -1;
	const [selected, setSelected] = useState(index);

	// The URL moved (an arrow, back/forward): the strip follows.
	useEffect(() => {
		if (api && index >= 0 && api.selectedScrollSnap() !== index)
			api.scrollTo(index);
	}, [api, index]);

	useEffect(() => {
		if (!api || !dates) return;
		// Picked: the top row's date, and nothing else.
		const select = () => {
			const date = dates[api.selectedScrollSnap()];
			if (date) onLive(date);
		};
		// At rest: the neighbours draw and the URL follows.
		const settle = () => {
			const i = api.selectedScrollSnap();
			setSelected(i);
			const date = dates[i];
			if (date && date !== shown?.date)
				navigate({ search: (s) => ({ ...s, night: date }), replace: true });
		};
		api.on("select", select);
		api.on("settle", settle);
		return () => {
			api.off("select", select);
			api.off("settle", settle);
		};
	}, [api, dates, shown?.date, navigate, onLive]);

	if (isPending || !dates) {
		return <Skeleton className="h-[420px] w-full rounded-3xl" />;
	}
	// Nights are kept from the sync onwards; before that there are only the
	// totals below.
	if (index < 0) return null;
	const near = selected >= 0 ? selected : index;
	return (
		<Carousel opts={{ startIndex: index }} setApi={setApi}>
			<CarouselContent>
				{dates.map((date, i) => (
					<CarouselItem key={date}>
						{/* Two either side: a quick second swipe still lands on a
						    drawn night. */}
						{Math.abs(i - near) <= 2 ? <NightSlide date={date} /> : null}
					</CarouselItem>
				))}
			</CarouselContent>
		</Carousel>
	);
});

function NightSlide({ date }: { date: string }) {
	const { data: night } = useSleepNight(date);
	return night ? (
		<SleepNightCard night={night} detail />
	) : (
		<Skeleton className="h-[420px] w-full rounded-3xl" />
	);
}

/** Months in full (the row has the page's width): days for weeks, months
 *  for 6m and 1y, with the years only where the period crosses one or
 *  isn't this one. */
function periodLabel(range: Range, start: Date, end: Date) {
	const months = range === "6m" || range === "1y";
	const short = months ? "monthLong" : "dayMonthLong";
	const withYear = months ? "monthYearLong" : "dayMonthYearLong";
	const thisYear = isSameYear(end, new Date());
	if (isSameYear(start, end)) {
		const from = formatDate(start, short);
		return `${from} – ${formatDate(end, thisYear ? short : withYear)}`;
	}
	return `${formatDate(start, withYear)} – ${formatDate(end, withYear)}`;
}

/** How the chart groups readings: a day each over weeks, a week each over
 *  six months and a month each over a year, as Apple Health does, so a year
 *  of daily calories is twelve bars rather than a comb. */
const bucket: Record<Range, (d: Date) => Date> = {
	"4w": startOfDay,
	"12w": startOfDay,
	"6m": (d) => startOfWeek(d, { weekStartsOn: 1 }),
	"1y": startOfMonth,
};
const bucketLabel: Record<Range, (at: number) => string> = {
	"4w": (at) => formatDate(at, "weekdayDayMonth"),
	"12w": (at) => formatDate(at, "weekdayDayMonth"),
	"6m": (at) => t("metrics.page.weekOf", { date: formatDate(at, "dayMonth") }),
	"1y": (at) => formatDate(at, "monthYearLong"),
};
/** What the headline is while a finger rests on a point. */
function captionOf({ t: at, partial }: Row, grain: Range) {
	const date = bucketLabel[grain](at);
	// Today's running total is only drawn day by day, so never both.
	if (partial) return t("metrics.page.pointSoFar", { date });
	return bucketDays[grain][0] === 1
		? date
		: t("metrics.page.pointAverage", { date });
}
/** A group's length in days, and how many of them it needs recorded to be
 *  drawn: a month with three days worn isn't a month of low calories. */
const bucketDays: Record<Range, [length: number, needed: number]> = {
	"4w": [1, 1],
	"12w": [1, 1],
	"6m": [7, 4],
	"1y": [31, 10],
};

/** Totals that build up through the day: today's is only so far. */
const cumulative = (entity: string) =>
	/^(calories_total|steps|intensity_minutes)/.test(entity);

/** One series over the period: a headline number (the period's average, or
 *  the day a finger rests on), its chart, a key, and its spread. */
// Memoised: a night swiped above re-renders the page, not these charts.
const Trend = memo(function Trend({
	metric,
	entity,
	label,
	format: fmt,
	unit,
	range,
	startDate,
	endDate,
	last,
	onShowLast,
	main = false,
}: {
	metric: Metric;
	entity: string;
	/** A heading over the trend; the page's title says what the main one is. */
	label?: string;
	format: (v: number) => string;
	unit: string;
	range: Range;
	startDate: string;
	endDate: string;
	/** The latest reading's date, for an empty period to point at. */
	last?: string | null;
	onShowLast?: () => void;
	main?: boolean;
}) {
	const [active, setActive] = useState<Row>();
	// The pair and the band belong to the metric's own number only.
	const extra = main
		? [metric.pair, ...(metric.band ?? []), ...(metric.stack?.entities ?? [])]
		: [];
	const entities = [entity, ...extra].filter((e): e is string => e != null);
	// Daily totals over twelve weeks are 84 slivers: a bar a week instead.
	const grain: Range = cumulative(entity) && range === "12w" ? "6m" : range;
	const daily = grain === "4w" || grain === "12w";
	// A trailing average needs the days before the period too, so its first
	// points average a full window rather than a night or two. Grouped by
	// week or month, the groups are averages already.
	const rolling = main && daily ? metric.rolling : undefined;
	const loadFrom = rolling
		? format(subDays(new Date(`${startDate}T00:00`), rolling - 1), "yyyy-MM-dd")
		: startDate;
	const results = useQueries({
		queries: entities.map((e, i) =>
			trendsOptions(e, i === 0 ? loadFrom : startDate, endDate),
		),
	});
	const [loaded, ...rest] = entities.map((_, i) => readings(results[i]?.data));
	const periodStart = new Date(`${startDate}T00:00`).getTime();
	// Today's running total is drawn faded, and counts for nothing below.
	const today = cumulative(entity) ? startOfDay(new Date()).getTime() : NaN;
	const series = loaded?.filter((r) => r.date.getTime() >= periodStart);
	const pair = main && metric.pair ? rest.shift() : undefined;
	const [low, high] = main && metric.band ? [rest.shift(), rest.shift()] : [];
	const [bottom, top] =
		main && metric.stack ? [rest.shift(), rest.shift()] : [];
	// A daily total reads as bars, like calories; a measure as a line.
	const bars = cumulative(entity) && !bottom;

	const byDay = new Map<number, Row>();
	const row = (r: Reading) => {
		const at = r.date.getTime();
		const existing = byDay.get(at) ?? { t: at };
		byDay.set(at, existing);
		return existing;
	};
	for (const r of series ?? []) {
		row(r).value = r.value;
		if (r.date.getTime() === today) row(r).partial = true;
		if (rolling) {
			// The nights recorded in the `rolling` days up to this one.
			const window = (loaded ?? []).filter((x) => {
				const days = differenceInCalendarDays(r.date, x.date);
				return days >= 0 && days < rolling;
			});
			row(r).rolling = avg(window.map((x) => x.value));
		}
	}
	for (const r of pair ?? []) row(r).pair = r.value;
	for (const r of bottom ?? [])
		if (byDay.has(r.date.getTime())) row(r).bottom = r.value;
	for (const r of top ?? [])
		if (byDay.has(r.date.getTime())) row(r).top = r.value;
	for (const r of low ?? []) {
		const h = high?.find((x) => x.date.getTime() === r.date.getTime());
		// Only under a night that has its number: a band-only row would
		// break the line, which breaks only for a missing stretch.
		if (h && byDay.has(r.date.getTime())) row(r).band = [r.value, h.value];
	}
	// A stacked day counts only with both its parts: a day of active
	// calories alone is no day's total.
	const whole = (d: Row) => !bottom || (d.bottom != null && d.top != null);
	for (const [at, d] of byDay) if (!whole(d)) byDay.delete(at);
	const complete = (series ?? []).filter((r) => {
		const d = byDay.get(r.date.getTime());
		return d && !d.partial;
	});
	const from = new Date(`${startDate}T00:00`).getTime();
	const to = new Date(`${endDate}T00:00`).getTime();
	// Today, still running, is no day yet in the count either.
	const days = differenceInCalendarDays(to, from) + (to === today ? 0 : 1);
	// Worn most days: then a group short of days is left out, and a missing
	// stretch breaks the line. A weekly weigh-in is neither.
	const dense = complete.length >= days / 2;
	const [length, needed] = bucketDays[grain];
	const data = withGaps(
		group(
			[...byDay.values()]
				.filter((d) => daily || !d.partial)
				.sort((a, b) => a.t - b.t),
			bucket[grain],
			dense ? needed : 1,
		),
		// Day by day, a night or two missed is joined over, as Apple Health
		// does; a longer stretch breaks the line.
		dense ? (daily ? 2 : length) : Infinity,
	);
	for (const d of data)
		if (d.value != null && d.pair != null) d.range = [d.pair, d.value];
	const values = complete.map((r) => r.value);
	// Round ticks over everything drawn: the line, its pair and its band.
	const drawn = [
		...data.flatMap((d) => [d.value, d.pair]),
		...data.flatMap((d) => d.band ?? []),
	].filter((v): v is number => v != null);
	// Bars stand on zero.
	const scale = niceTicks(
		bottom || bars ? 0 : Math.min(...drawn),
		Math.max(...drawn),
	);
	const pairs = (pair ?? [])
		.filter((r) => r.date.getTime() !== today)
		.map((r) => r.value);
	// A pair's averages whole: Body Battery's 94.4 is no reading anyone has.
	const round = (v: number) => fmt(pairs.length ? Math.round(v) : v);
	const domain = [Math.min(from, data[0]?.t ?? from), to];
	// Evenly over the period, not only where there are readings.
	const ticks = [0, 1, 2, 3].map((i) => from + ((to - from) * i) / 3);
	const dots = !bottom && !bars && (pair || data.length <= 60);
	const hasBand = data.some((d) => d.band);
	// Keyed only once it's there to see: a morning's sliver isn't.
	const shownPartial = data.some(
		(d) =>
			d.partial &&
			(d.value ?? 0) >= 0.04 * (scale?.domain[1] ?? Number.POSITIVE_INFINITY),
	);

	const config = {
		value: {
			label: metric.pair
				? (metric.pairLabels?.[0] ?? t("metrics.labels.systolic"))
				: label,
			color: "var(--primary)",
		},
		pair: {
			label: metric.pairLabels?.[1] ?? t("metrics.labels.diastolic"),
			color: "var(--primary)",
		},
		bottom: { label: metric.stack?.labels[0] ?? "", color: "var(--primary)" },
		top: { label: metric.stack?.labels[1] ?? "", color: "var(--primary)" },
		band: { label: t("metrics.page.usualRange"), color: "var(--chart-1)" },
		rolling: {
			label: t("metrics.page.rollingAverage", { n: rolling ?? 7 }),
			// Not another purple: it has to stand apart from the nightly line.
			color: "var(--foreground)",
		},
	} satisfies ChartConfig;

	// The headline: what's under the finger, else the period's average.
	const point = active?.value != null ? active : undefined;
	// What the number is where the page's title doesn't say: HRV's nightly
	// average, blood pressure's systolic / diastolic.
	const what = main && !label ? metric.label : undefined;
	const caption = point
		? captionOf(point, grain)
		: !what
			? metric.pairLabels
				? t("metrics.page.dailyAverage")
				: t("metrics.page.average")
			: (metric.averageLabel ?? what);
	const headline = point
		? { value: point.value as number, pair: point.pair }
		: values.length
			? { value: avg(values), pair: pairs.length ? avg(pairs) : undefined }
			: undefined;
	// Body Battery's two numbers each named; blood pressure as 118/76.
	const split = metric.pairLabels && headline?.pair != null;
	const pending = results.some((r) => r.isPending);
	const stat = (of: (v: number[]) => number) =>
		pairs.length ? `${round(of(values))}/${round(of(pairs))}` : fmt(of(values));

	return (
		// No frame: the page's sections are told apart by space alone.
		// Sections after the first set well apart.
		<section className={cn("flex flex-col gap-3", !main && "mt-6")}>
			{label && <h3 className="title-section">{label}</h3>}
			{pending ? (
				<>
					<div className="flex flex-col gap-1">
						<Skeleton className="h-4 w-16" />
						<Skeleton className="h-9 w-32" />
					</div>
					<Skeleton className="h-[220px] w-full" />
				</>
			) : !headline ? (
				<Empty className="h-[260px] gap-3 p-0">
					<EmptyDescription>
						{t("metrics.page.nothingInPeriod")}
					</EmptyDescription>
					{last && onShowLast && (
						<Button variant="outline" size="sm" onClick={onShowLast}>
							{t("metrics.page.lastMeasured", {
								date: formatDate(parseISO(last), "dayMonthYear"),
							})}
						</Button>
					)}
				</Empty>
			) : (
				<>
					<div className="flex flex-col">
						<span className="text-sm text-muted-foreground">{caption}</span>
						<span
							className={cn(
								"flex items-baseline gap-4 font-semibold tracking-tight tabular-nums",
								main ? "text-4xl" : "text-3xl",
							)}
						>
							{split ? (
								<>
									<Figure
										value={round(headline.value)}
										unit={metric.pairLabels?.[0] ?? ""}
									/>
									<Figure
										value={round(headline.pair as number)}
										unit={metric.pairLabels?.[1] ?? ""}
									/>
								</>
							) : (
								<Figure
									value={
										headline.pair != null
											? `${round(headline.value)}/${round(headline.pair)}`
											: fmt(headline.value)
									}
									unit={unit}
								/>
							)}
						</span>
					</div>
					<ChartContainer
						config={config}
						// No page scroll while a finger scrubs sideways.
						className="h-[220px] w-full touch-pan-y select-none"
					>
						<ComposedChart
							data={data}
							margin={{ left: 0, right: 0, top: 8 }}
							barCategoryGap="20%"
							onMouseMove={(s) => {
								const i = Number(s.activeTooltipIndex);
								setActive(Number.isInteger(i) ? data[i] : undefined);
							}}
							onMouseLeave={() => setActive(undefined)}
							onTouchEnd={() => setActive(undefined)}
						>
							<CartesianGrid vertical={false} strokeDasharray="3 3" />
							{/* On the right, as Apple Health has it: the left edge is
							    the chart's start, not a column of numbers. */}
							<YAxis
								orientation="right"
								tickLine={false}
								axisLine={false}
								width={36}
								domain={scale?.domain}
								ticks={scale?.ticks}
								// Plain numbers: the unit is in the headline; thousands as
								// "20k", or steps' "20000" is clipped.
								tickFormatter={(v: number) =>
									Math.abs(v) >= 1000
										? t("metrics.thousands", { n: formatShort(v / 1000) })
										: formatShort(v)
								}
							/>
							<XAxis
								dataKey="t"
								type="number"
								scale="time"
								domain={domain}
								ticks={ticks}
								// The first and last marks whole, not cut by the edges.
								padding={{
									left: daily ? 8 : 16,
									right: daily ? 8 : 16,
								}}
								// Every tick: the ends are anchored inside, so none overlap.
								interval={0}
								tickLine={false}
								axisLine={false}
								tickMargin={8}
								// The ends' labels inside the chart, not half off it.
								tick={({ x, y, payload, index }) => (
									<text
										x={x}
										y={y}
										dy={12}
										fontSize={12}
										fill="var(--muted-foreground)"
										textAnchor={
											index === 0 ? "start" : index === 3 ? "end" : "middle"
										}
									>
										{formatDate(
											payload.value,
											range === "1y" ? "month" : "dayMonth",
										)}
									</text>
								)}
							/>
							{/* The headline shows what's under the finger: only a
							    line marks where. */}
							<ChartTooltip
								cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }}
								content={() => null}
							/>
							{hasBand && (
								<Area
									dataKey="band"
									type="linear"
									stroke="none"
									fill="var(--color-band)"
									fillOpacity={0.2}
									isAnimationActive={false}
									activeDot={false}
								/>
							)}
							{bottom && (
								<>
									<Bar
										dataKey="bottom"
										stackId="stack"
										fill="var(--color-bottom)"
										fillOpacity={0.2}
										maxBarSize={24}
										isAnimationActive={false}
									>
										{data.map((d) => (
											<Cell key={d.t} fillOpacity={d.partial ? 0.1 : 0.2} />
										))}
									</Bar>
									<Bar
										dataKey="top"
										stackId="stack"
										fill="var(--color-top)"
										radius={[3, 3, 0, 0]}
										maxBarSize={24}
										isAnimationActive={false}
									>
										{data.map((d) => (
											<Cell
												key={d.t}
												fillOpacity={d.partial ? 0.4 : 1}
												// Today, still running: outlined, dashed.
												stroke={d.partial ? "var(--primary)" : undefined}
												strokeDasharray={d.partial ? "3 2" : undefined}
												strokeWidth={d.partial ? 1.5 : 0}
											/>
										))}
									</Bar>
								</>
							)}
							{bars && (
								<Bar
									dataKey="value"
									fill="var(--color-value)"
									radius={[3, 3, 0, 0]}
									maxBarSize={24}
									isAnimationActive={false}
								>
									{data.map((d) => (
										<Cell
											key={d.t}
											fillOpacity={d.partial ? 0.4 : 1}
											// Today, still running: outlined, dashed.
											stroke={d.partial ? "var(--primary)" : undefined}
											strokeDasharray={d.partial ? "3 2" : undefined}
											strokeWidth={d.partial ? 1.5 : 0}
										/>
									))}
								</Bar>
							)}
							{/* A pair, as Garmin draws Body Battery: each day a bar from
							    low to high with a dot at each end, no lines between days. */}
							{pair && (
								<Bar
									dataKey="range"
									fill="var(--color-value)"
									fillOpacity={0.2}
									radius={3}
									maxBarSize={8}
									isAnimationActive={false}
									legendType="none"
									tooltipType="none"
								/>
							)}
							{!bars &&
								(["value", "pair"] as const).map(
									(k) =>
										(k === "value" || pair) && (
											<Line
												key={k}
												dataKey={k}
												type="linear"
												stroke={pair || bottom ? "none" : `var(--color-${k})`}
												strokeWidth={2}
												// A missing stretch shows as one: no line across it.
												connectNulls={false}
												isAnimationActive={false}
												// Dots for sparse series, as Garmin does; a daily
												// stretch would be a solid bead chain. A pair is only
												// dots. A stack's total is its bars' height.
												dot={
													dots
														? {
																// Many pairs: smaller, or they crowd.
																r: data.length > 60 ? 1.5 : 3,
																fill: "var(--background)",
																stroke: `var(--color-${k})`,
																strokeWidth: data.length > 60 ? 1.5 : 2,
															}
														: false
												}
												activeDot={
													bottom
														? false
														: {
																r: 5,
																fill: `var(--color-${k})`,
																stroke: "var(--background)",
																strokeWidth: 2,
															}
												}
											/>
										),
								)}
							{rolling && (
								<Line
									dataKey="rolling"
									type="monotone"
									stroke="var(--color-rolling)"
									strokeOpacity={0.5}
									strokeWidth={1.5}
									strokeDasharray="4 4"
									connectNulls
									dot={false}
									activeDot={false}
									isAnimationActive={false}
								/>
							)}
						</ComposedChart>
					</ChartContainer>
					{/* What the marks mean, where it isn't one plain line. */}
					{(hasBand || rolling || bottom || shownPartial) && (
						<ul className="-mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
							{bottom && (
								<>
									<Key swatch="bg-primary/20">{metric.stack?.labels[0]}</Key>
									<Key swatch="bg-primary">{metric.stack?.labels[1]}</Key>
								</>
							)}
							{hasBand && (
								<Key swatch="bg-chart-1/30">
									{t("metrics.page.yourUsualRange")}
								</Key>
							)}
							{rolling && (
								<Key swatch="h-0 rounded-none border-t-[1.5px] border-dashed border-foreground/50 bg-transparent">
									{t("metrics.page.rollingAverage", { n: rolling })}
								</Key>
							)}
							{shownPartial && (
								<Key swatch="border border-dashed border-primary bg-primary/40">
									{t("metrics.page.todaySoFar")}
								</Key>
							)}
						</ul>
					)}
					{/* The spread, and how much of the period it rests on. */}
					<dl className="mt-1 grid grid-cols-3 rounded-2xl bg-muted/60 py-3 text-center">
						<Stat
							label={
								daily ? t("metrics.page.lowest") : t("metrics.page.lowestDay")
							}
							value={
								// A day's range: the lowest low, the highest high.
								split ? round(Math.min(...pairs)) : stat((v) => Math.min(...v))
							}
							unit={pairs.length ? "" : unit}
						/>
						<Stat
							label={
								daily ? t("metrics.page.highest") : t("metrics.page.highestDay")
							}
							value={
								split ? round(Math.max(...values)) : stat((v) => Math.max(...v))
							}
							unit={pairs.length ? "" : unit}
						/>
						<Stat
							label={t("metrics.page.daysRecorded")}
							value={t("metrics.page.daysOf", { n: values.length, days })}
							unit=""
							quiet
						/>
					</dl>
				</>
			)}
		</section>
	);
});

function Figure({ value, unit }: { value: string; unit: string }) {
	return (
		<span>
			{value}
			{unit && (
				<span className="ml-1 text-base font-medium tracking-normal text-muted-foreground">
					{unit}
				</span>
			)}
		</span>
	);
}

function Key({ swatch, children }: { swatch: string; children: ReactNode }) {
	return (
		<li className="flex items-center gap-1.5">
			<span className={cn("inline-block h-2.5 w-3 rounded-sm", swatch)} />
			{children}
		</li>
	);
}

function Stat({
	label,
	value,
	unit,
	quiet = false,
}: {
	label: string;
	value: string;
	unit: string;
	/** About the figures rather than one of them: set down a size. */
	quiet?: boolean;
}) {
	return (
		<div className="flex flex-col gap-0.5 px-2">
			<dt className="text-[13px] text-muted-foreground">{label}</dt>
			<dd
				className={cn(
					"tabular-nums",
					quiet
						? "pt-0.5 text-[15px] text-muted-foreground"
						: "text-lg font-semibold",
				)}
			>
				{value}
				{unit && (
					<span className="ml-0.5 text-xs font-medium text-muted-foreground">
						{unit}
					</span>
				)}
			</dd>
		</div>
	);
}
