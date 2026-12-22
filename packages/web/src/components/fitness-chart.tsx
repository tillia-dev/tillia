import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { type ReactNode, useState } from "react";
import {
	Area,
	CartesianGrid,
	ComposedChart,
	Line,
	ReferenceArea,
	ReferenceLine,
	XAxis,
	YAxis,
} from "recharts";
import { fitnessOptions } from "@/api/activities.query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { formatShortDate } from "@/lib/activity";
import { docsUrl } from "@/lib/docs";
import { formatForm, lastDays } from "@/lib/fitness";

const RANGES = [
	{ days: 90, short: "3M", long: "3 months" },
	{ days: 180, short: "6M", long: "6 months" },
	{ days: 365, short: "1Y", long: "year" },
];

/** Drawn in this order, so fitness sits on top. */
const COLORS = {
	form: "var(--color-muted-foreground)",
	fatigue: "var(--color-fatigue)",
	fitness: "var(--primary)",
};

type Fitness = Awaited<
	ReturnType<NonNullable<ReturnType<typeof fitnessOptions>["queryFn"]>>
>;

function Chart({
	data,
	today,
	range,
}: {
	data: Fitness & { settledOn: string };
	today: string;
	range: number;
}) {
	const [hovered, setHovered] = useState<number | undefined>(undefined);
	const days = lastDays(data.days, range);
	const shown =
		(hovered === undefined ? undefined : days[hovered]) ?? days.at(-1);
	const unsettled = days.filter((d) => d.date < data.settledOn);
	// A year is read by month, as long as there are months to mark.
	const months = days.filter((d) => d.date.endsWith("-01")).map((d) => d.date);
	const byMonth = range === 365 && months.length > 1;

	const onMove = (state: { activeTooltipIndex?: unknown }) => {
		const i = state.activeTooltipIndex;
		setHovered(i === undefined || i === null ? undefined : Number(i));
	};

	const readout: { key: keyof typeof COLORS; label: string; value: string }[] =
		shown
			? [
					{
						key: "fitness",
						label: "Fitness",
						value: String(Math.round(shown.fitness)),
					},
					{
						key: "fatigue",
						label: "Fatigue",
						value: String(Math.round(shown.fatigue)),
					},
					{
						key: "form",
						label: "Form",
						value: formatForm(shown.fitness, shown.fatigue),
					},
				]
			: [];

	return (
		<Card className="gap-4">
			<CardContent className="flex flex-col gap-4">
				<div aria-live="polite">
					<p className="text-xs font-medium text-muted-foreground">
						{shown && shown.date !== today
							? formatShortDate(shown.date)
							: "Today"}
					</p>
					<ul className="mt-1 flex flex-wrap gap-x-6 gap-y-2">
						{readout.map((item) => (
							<li key={item.key} className="flex items-center gap-2">
								<span
									aria-hidden
									className="size-2.5 rounded-full"
									style={{ background: COLORS[item.key] }}
								/>
								<span className="text-sm text-muted-foreground">
									{item.label}
								</span>
								<span className="text-2xl font-semibold tabular-nums tracking-tight">
									{item.value}
								</span>
							</li>
						))}
					</ul>
				</div>
				{/* No config: its --color-fatigue would refer to itself. */}
				<ChartContainer config={{}} className="h-[240px] w-full">
					<ComposedChart
						data={days}
						accessibilityLayer
						onMouseMove={onMove}
						onTouchMove={onMove}
						onMouseLeave={() => setHovered(undefined)}
					>
						<CartesianGrid vertical={false} strokeOpacity={0.5} />
						<XAxis
							dataKey="date"
							tickLine={false}
							axisLine={false}
							tickMargin={8}
							minTickGap={32}
							{...(byMonth ? { ticks: months } : {})}
							tickFormatter={(date: string) =>
								byMonth
									? new Date(date).toLocaleDateString("en-US", {
											month: "short",
											timeZone: "UTC",
										})
									: formatShortDate(date)
							}
						/>
						<YAxis
							width={32}
							tickCount={4}
							tickLine={false}
							axisLine={false}
							allowDecimals={false}
						/>
						{unsettled[0] && (
							<ReferenceArea
								x1={unsettled[0].date}
								x2={unsettled.at(-1)?.date}
								fill="var(--color-muted-foreground)"
								fillOpacity={0.08}
							/>
						)}
						<ReferenceLine
							y={0}
							stroke="var(--color-muted-foreground)"
							strokeOpacity={0.4}
						/>
						{/* The readout above is the tooltip; this draws the cursor. */}
						<ChartTooltip
							content={() => null}
							cursor={{ stroke: "var(--color-border)" }}
						/>
						<Area
							dataKey="form"
							baseValue={0}
							stroke={COLORS.form}
							strokeWidth={1.5}
							fill={COLORS.form}
							fillOpacity={0.12}
							dot={false}
							isAnimationActive={false}
						/>
						<Line
							dataKey="fatigue"
							stroke={COLORS.fatigue}
							strokeWidth={2}
							dot={false}
							isAnimationActive={false}
						/>
						<Line
							dataKey="fitness"
							stroke={COLORS.fitness}
							strokeWidth={2}
							dot={false}
							isAnimationActive={false}
						/>
					</ComposedChart>
				</ChartContainer>
				<a
					href={docsUrl("features/fitness")}
					target="_blank"
					rel="noreferrer"
					className="self-start text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
				>
					How this is calculated
				</a>
			</CardContent>
		</Card>
	);
}

/**
 * Fitness, fatigue and form over every sport. It takes no sport filter: load
 * from one sport tires you for the others.
 */
export function FitnessChart() {
	const [range, setRange] = useState(180);
	const today = format(new Date(), "yyyy-MM-dd");
	const { data, isError } = useQuery(fitnessOptions(today));

	let body: ReactNode;
	if (data?.start && data.settledOn) {
		body = (
			<Chart
				data={{ ...data, settledOn: data.settledOn }}
				today={today}
				range={range}
			/>
		);
	} else if (data || isError) {
		body = (
			<p className="text-sm text-muted-foreground">
				{data
					? "None of your sessions has a training load yet. Garmin works it out from heart rate, and not every watch does."
					: "Couldn't load this chart. Try again in a moment."}
			</p>
		);
	} else {
		body = <Skeleton className="h-[420px] rounded-2xl" />;
	}

	return (
		<section className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 className="font-display text-3xl font-semibold tracking-[-0.01em]">
					Fitness, fatigue and form
				</h2>
				{data?.start && (
					<fieldset
						aria-label="Fitness period"
						className="flex gap-0.5 rounded-lg border bg-muted/50 p-0.5"
					>
						{RANGES.map((r) => (
							<Button
								key={r.days}
								size="sm"
								variant={range === r.days ? "default" : "ghost"}
								aria-pressed={range === r.days}
								aria-label={`Last ${r.long}`}
								className="h-7 px-2.5"
								onClick={() => setRange(r.days)}
							>
								{r.short}
							</Button>
						))}
					</fieldset>
				)}
			</div>
			{body}
		</section>
	);
}
