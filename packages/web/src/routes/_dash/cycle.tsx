import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { differenceInCalendarDays, format, parseISO, subDays } from "date-fns";
import type { ReactNode } from "react";
import {
	CartesianGrid,
	ComposedChart,
	Line,
	ReferenceArea,
	ReferenceLine,
	XAxis,
	YAxis,
} from "recharts";
import { type CycleData, type CycleDay, cycleOptions } from "@/api/cycle.query";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	type ChartConfig,
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_dash/cycle")({
	component: RouteComponent,
});

const today = () => format(new Date(), "yyyy-MM-dd");
const show = (date: string) => format(parseISO(date), "EEE d MMM");
const isPeriod = (d: CycleDay) =>
	d.flow === "light" || d.flow === "medium" || d.flow === "heavy";

function RouteComponent() {
	const { data, isPending, isError } = useQuery(cycleOptions);

	return (
		<div className="space-y-6">
			{isPending ? (
				<Skeleton className="h-48 w-full rounded-3xl" />
			) : isError ? (
				<p className="text-sm text-muted-foreground">
					Couldn't load your cycle; try again.
				</p>
			) : (
				<>
					<Summary data={data} />
					<TemperatureChart data={data} />
					<PastCycles cycles={data.cycles} />
				</>
			)}
			<p className="text-xs text-muted-foreground">
				Estimates from your own logs, not a contraceptive method.
			</p>
		</div>
	);
}

function Row({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="flex items-baseline">
			<span className="w-36 shrink-0 text-sm text-muted-foreground">
				{label}
			</span>
			<span className="min-w-0 text-sm">{children}</span>
		</div>
	);
}

function Summary({ data }: { data: CycleData }) {
	const { current } = data;
	return (
		<Card>
			<CardHeader>
				<CardTitle>{current ? `Day ${current.day}` : "No cycle yet"}</CardTitle>
				{!current && (
					<CardDescription>
						Log the first day of a period to start.
					</CardDescription>
				)}
			</CardHeader>
			{current && (
				<CardContent className="space-y-2">
					<Row label="Cycle started">{show(current.start)}</Row>
					<Row label="Next period">
						{show(current.nextPeriod)}{" "}
						<span className="text-muted-foreground">
							({inDays(current.nextPeriod)})
						</span>
					</Row>
					<Row
						label={current.ovulation ? "Ovulation" : "Ovulation (predicted)"}
					>
						{show(current.ovulation ?? current.predictedOvulation)}
						{current.ovulationWindow && (
							<span className="text-muted-foreground">
								{" "}
								(± {margin(current.ovulationWindow)} days)
							</span>
						)}
					</Row>
					{current.ovulationSource && (
						<Row label="Rests on">{restsOn(current)}</Row>
					)}
					<Row label="Fertile window">
						{show(current.fertileWindow.start)} –{" "}
						{show(current.fertileWindow.end)}
					</Row>
					<Row label="Average cycle">{data.averageLength} days</Row>
				</CardContent>
			)}
		</Card>
	);
}

const margin = (w: { start: string; end: string }) =>
	differenceInCalendarDays(parseISO(w.end), parseISO(w.start)) / 2;

const signalNames: Record<string, string> = {
	lh: "your LH test",
	temperature: "your temperature",
	heart_rate: "your resting heart rate",
	mucus: "your cervical mucus",
	hrv: "HRV",
};

/** In plain words, what the confirmed ovulation is read from. */
function restsOn(current: NonNullable<CycleData["current"]>) {
	const sources = {
		lh: "your LH test",
		temperature: "your temperature shift",
		heart_rate: "your resting heart rate",
	};
	const own = current.ovulationSource ? sources[current.ovulationSource] : "";
	const others = current.agreeing.map((a) => signalNames[a] ?? a);
	const unbacked =
		current.ovulationSource === "heart_rate" &&
		!current.agreeing.includes("hrv");
	return `From ${own}${others.length ? `, confirmed by ${others.join(" and ")}` : " alone"}${unbacked ? "; HRV doesn't back it up, so less sure" : ""}.`;
}

function inDays(date: string) {
	const n = differenceInCalendarDays(parseISO(date), new Date());
	if (n === 0) return "today";
	if (n === 1) return "tomorrow";
	if (n > 0) return `in ${n} days`;
	return n === -1 ? "1 day late" : `${-n} days late`;
}

const time = (date: string) => parseISO(date).getTime();
const HALF_DAY = 12 * 60 * 60 * 1000;

function TemperatureChart({ data }: { data: CycleData }) {
	const { current } = data;
	const cycle = current
		? data.cycles.find((c) => c.start === current.start)
		: undefined;
	// The current cycle up to its expected end, or else the last five weeks.
	const from = current?.start ?? format(subDays(new Date(), 34), "yyyy-MM-dd");
	const end = current
		? format(subDays(parseISO(current.nextPeriod), 1), "yyyy-MM-dd")
		: today();
	const to = end > today() ? end : today();
	const days = data.days.filter((d) => d.date >= from && d.date <= to);
	const points = days
		.filter((d) => d.temperatureC !== null)
		.map((d) => ({ t: time(d.date), temperatureC: d.temperatureC }));
	const temps = points.map((p) => p.temperatureC as number);
	const low = Math.min(...temps, cycle?.coverlineC ?? Infinity);
	const high = Math.max(...temps, cycle?.coverlineC ?? -Infinity);

	const config = {
		temperatureC: { label: "Temperature", color: "var(--primary)" },
	} satisfies ChartConfig;

	return (
		<section className="flex flex-col gap-4">
			<span className="text-lg font-semibold tracking-tight">
				Temperature
				<span className="text-muted-foreground"> (°C)</span>
			</span>
			{points.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					No temperatures logged {current ? "this cycle" : "lately"}.
				</p>
			) : (
				<ChartContainer config={config} className="h-[240px] w-full">
					<ComposedChart data={points} margin={{ left: 0, right: 8, top: 8 }}>
						<CartesianGrid vertical={false} />
						<YAxis
							tickLine={false}
							axisLine={false}
							width={44}
							domain={[
								Math.floor((low - 0.1) * 10) / 10,
								Math.ceil((high + 0.1) * 10) / 10,
							]}
							tickFormatter={(v: number) => v.toFixed(1)}
						/>
						<XAxis
							dataKey="t"
							type="number"
							scale="time"
							domain={[time(from) - HALF_DAY, time(to) + HALF_DAY]}
							tickLine={false}
							axisLine={false}
							tickMargin={8}
							tickFormatter={(t: number) => format(t, "d MMM")}
						/>
						<ChartTooltip
							cursor={false}
							content={
								<ChartTooltipContent
									labelFormatter={(_, p) =>
										format(p[0]?.payload.t ?? 0, "EEE d MMM")
									}
								/>
							}
						/>
						{days.filter(isPeriod).map((d) => (
							<ReferenceArea
								key={d.date}
								x1={time(d.date) - HALF_DAY}
								x2={time(d.date) + HALF_DAY}
								fill="var(--destructive)"
								fillOpacity={0.15}
								ifOverflow="hidden"
							/>
						))}
						{current && (
							<ReferenceArea
								x1={time(current.fertileWindow.start) - HALF_DAY}
								x2={time(current.fertileWindow.end) + HALF_DAY}
								fill="var(--chart-2)"
								fillOpacity={0.15}
								ifOverflow="hidden"
							/>
						)}
						{current && (
							<ReferenceLine
								x={time(current.ovulation ?? current.predictedOvulation)}
								stroke="var(--foreground)"
								strokeOpacity={0.6}
								strokeDasharray={current.ovulation ? undefined : "3 3"}
								ifOverflow="hidden"
							/>
						)}
						{cycle?.coverlineC != null && (
							<ReferenceLine
								y={cycle.coverlineC}
								stroke="var(--muted-foreground)"
								strokeDasharray="5 4"
							/>
						)}
						<Line
							dataKey="temperatureC"
							type="linear"
							stroke="var(--color-temperatureC)"
							strokeWidth={2}
							connectNulls
							isAnimationActive={false}
							dot={{ r: 3, fill: "var(--card)", strokeWidth: 2 }}
						/>
					</ComposedChart>
				</ChartContainer>
			)}
			<ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs">
				<Key color="var(--primary)" label="Temperature" />
				<Key color="var(--destructive)" label="Period" />
				<Key color="var(--chart-2)" label="Fertile window" />
				<Key color="var(--foreground)" label="Ovulation" />
				<Key color="var(--muted-foreground)" label="Coverline" />
			</ul>
		</section>
	);
}

function PastCycles({ cycles }: { cycles: CycleData["cycles"] }) {
	if (cycles.length === 0) return null;
	return (
		<section className="flex flex-col gap-2">
			<span className="text-lg font-semibold tracking-tight">Cycles</span>
			<table className="w-full text-sm">
				<thead className="text-left text-muted-foreground">
					<tr>
						<th className="py-1 font-normal">Start</th>
						<th className="py-1 font-normal">Length</th>
						<th className="py-1 font-normal">Period</th>
						<th className="py-1 font-normal">Ovulation</th>
					</tr>
				</thead>
				<tbody className="tabular-nums">
					{[...cycles]
						.reverse()
						.slice(0, 12)
						.map((c) => (
							<tr key={c.start} className="border-t">
								<td className="py-1">{show(c.start)}</td>
								<td className="py-1">
									{c.length ? `${c.length} days` : "current"}
								</td>
								<td className="py-1">{c.periodDays} days</td>
								<td className="py-1">
									{c.ovulation
										? `day ${differenceInCalendarDays(parseISO(c.ovulation), parseISO(c.start)) + 1}`
										: "–"}
								</td>
							</tr>
						))}
				</tbody>
			</table>
		</section>
	);
}

/** A legend entry, drawn like the shared chart legend's (Exercise). */
function Key({ color, label }: { color: string; label: string }) {
	return (
		<li className="flex items-center gap-1.5">
			<span
				className="h-2 w-2 shrink-0 rounded-[2px]"
				style={{ backgroundColor: color }}
			/>
			{label}
		</li>
	);
}
