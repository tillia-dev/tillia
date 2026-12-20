import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { FileText } from "lucide-react";
import {
	CartesianGrid,
	ComposedChart,
	Line,
	ReferenceArea,
	XAxis,
	YAxis,
} from "recharts";
import { type MarkerHistory, markerOptions } from "@/api/labs.query";
import { BackButton } from "@/components/back-button";
import { FlagChip } from "@/components/lab-range";
import { Card } from "@/components/ui/card";
import {
	type ChartConfig,
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "@/components/ui/chart";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { dateLabel } from "@/lib/documents";
import { type Flag, flagInfo, formatRange, formatValue } from "@/lib/labs";
import { niceTicks } from "@/lib/ticks";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_dash/records_/marker/$key")({
	component: RouteComponent,
});

type Point = MarkerHistory["points"][number];

const config = {
	value: { label: "Value", color: "var(--primary)" },
} satisfies ChartConfig;

function RouteComponent() {
	const { key } = Route.useParams();
	const { data, isPending, isError, error } = useQuery(markerOptions(key));

	return (
		<div className="flex flex-col gap-6">
			<div className="flex items-center gap-2">
				<BackButton />
				<h2 className="ml-2 line-clamp-2 min-w-0 flex-1 text-lg leading-tight font-semibold">
					{data?.name ?? (isPending ? "" : "Marker")}
					{data?.unit && (
						<span className="ml-2 text-sm font-normal text-muted-foreground">
							{data.unit}
						</span>
					)}
				</h2>
			</div>
			{data?.about && (
				<p className="-mt-2 px-1 text-sm text-muted-foreground">{data.about}</p>
			)}
			{isPending ? (
				<>
					<Skeleton className="h-[260px] w-full rounded-3xl" />
					<Skeleton className="h-40 w-full rounded-3xl" />
				</>
			) : isError ? (
				<p className="text-muted-foreground">
					Couldn't load this marker: {error.message}
				</p>
			) : (
				<>
					{data.points.length === 0 ? (
						<Empty className="rounded-3xl border p-8">
							<EmptyDescription>
								No accepted values for this marker yet.
							</EmptyDescription>
						</Empty>
					) : (
						<>
							<History data={data} />
							<Readings data={data} />
						</>
					)}
					{data.excluded.length > 0 && <Excluded data={data} />}
				</>
			)}
		</div>
	);
}

/** Dots by flag, and by shape too, so colour is never the only cue: a
 *  triangle points the way out of range, a circle sits within it. */
function FlagDot(props: {
	cx?: number;
	cy?: number;
	payload?: Point & { shown: Flag | null };
}) {
	const { cx, cy, payload } = props;
	if (cx === undefined || cy === undefined || !payload) return null;
	const flag = payload.shown;
	if (flag === "high" || flag === "low") {
		const d = flag === "high" ? -1 : 1;
		return (
			<path
				d={`M ${cx - 5} ${cy - 3 * d} L ${cx + 5} ${cy - 3 * d} L ${cx} ${cy + 5 * d} Z`}
				className="fill-amber-500 stroke-card"
				strokeWidth={1.5}
			/>
		);
	}
	return (
		<circle
			cx={cx}
			cy={cy}
			r={4}
			fill="var(--card)"
			stroke="var(--primary)"
			strokeWidth={2}
		/>
	);
}

function History({ data }: { data: MarkerHistory }) {
	const points = data.points.map((p) => ({
		...p,
		t: parseISO(p.collectedAt).getTime(),
		shown: flagInfo(p.flag, p.refLow, p.refHigh)?.direction ?? null,
	}));
	// The band is the latest report's range; older reports may have used
	// another, and their own flags still say where they sat.
	const latest = points.at(-1);
	const low = latest?.refLow ?? null;
	const high = latest?.refHigh ?? null;
	const values = points.map((p) => p.value);
	const scale = niceTicks(
		Math.min(...values, low ?? Number.POSITIVE_INFINITY),
		Math.max(...values, high ?? Number.NEGATIVE_INFINITY),
	);
	const single = points.length === 1;
	const [t0, t1] = [points[0]?.t ?? 0, latest?.t ?? 0];
	// One reading gets a week either side, so it isn't drawn on the edge.
	const pad = single ? 7 * 864e5 : (t1 - t0) * 0.04;

	return (
		<Card className="rounded-3xl px-2 sm:px-4">
			<ChartContainer config={config} className="h-[260px] w-full">
				<ComposedChart data={points} margin={{ left: 0, right: 12, top: 12 }}>
					<CartesianGrid vertical={false} />
					{(low !== null || high !== null) && (
						<ReferenceArea
							y1={low ?? scale?.domain[0]}
							y2={high ?? scale?.domain[1]}
							// Recharts doesn't pass className to the rectangle: a fill
							// prop, the range bar's green.
							fill="var(--color-emerald-600)"
							fillOpacity={0.15}
							ifOverflow="extendDomain"
						/>
					)}
					<YAxis
						tickLine={false}
						axisLine={false}
						width={44}
						domain={scale?.domain}
						ticks={scale?.ticks}
						tickFormatter={(v: number) => formatValue(v, data.unit)}
					/>
					<XAxis
						dataKey="t"
						type="number"
						scale="time"
						domain={[t0 - pad, t1 + pad]}
						tickLine={false}
						axisLine={false}
						tickMargin={8}
						tickFormatter={(t: number) => format(t, "MMM yyyy")}
					/>
					<ChartTooltip
						cursor={false}
						content={
							<ChartTooltipContent
								labelFormatter={(_, p) =>
									format(p[0]?.payload.t ?? 0, "d MMM yyyy")
								}
								formatter={(value) =>
									`${formatValue(Number(value), data.unit)} ${data.unit}`
								}
							/>
						}
					/>
					<Line
						dataKey="value"
						type="linear"
						stroke={single ? "none" : "var(--color-value)"}
						strokeWidth={2}
						isAnimationActive={false}
						dot={<FlagDot />}
						activeDot={false}
					/>
				</ComposedChart>
			</ChartContainer>
		</Card>
	);
}

function Readings({ data }: { data: MarkerHistory }) {
	// Newest first: the one just added is the one looked for.
	const rows = [...data.points].reverse();
	return (
		<Card className="gap-0 overflow-x-auto rounded-3xl py-0">
			<table className="w-full text-sm tabular-nums">
				<caption className="sr-only">Readings of {data.name}</caption>
				<thead>
					<tr className="border-b text-xs font-medium text-muted-foreground">
						<th className="px-4 py-3 text-left font-medium">Date</th>
						<th className="px-4 py-3 text-right font-medium">Value</th>
						<th className="hidden px-4 py-3 text-right font-medium sm:table-cell">
							Range
						</th>
						<th className="px-4 py-3 text-left font-medium">
							<span className="sr-only">Against the range</span>
						</th>
						<th className="hidden px-4 py-3 text-left font-medium md:table-cell">
							Source
						</th>
					</tr>
				</thead>
				<tbody>
					{rows.map((p) => (
						<tr
							key={`${p.documentId}-${p.collectedAt}-${p.label}`}
							className="border-b align-top last:border-0"
						>
							<td className="px-4 py-3 whitespace-nowrap">
								{dateLabel(p.collectedAt)}
								{/* Phones: the source under the date. */}
								<Source point={p} className="mt-1 flex md:hidden" />
							</td>
							<td className="px-4 py-3 text-right whitespace-nowrap">
								<span className="font-medium">
									{formatValue(p.value, data.unit)}
								</span>
								{p.originalUnit !== null && p.originalUnit !== data.unit && (
									<span className="block text-xs text-muted-foreground">
										{formatValue(p.originalValue, p.originalUnit)}{" "}
										{p.originalUnit} as printed
									</span>
								)}
							</td>
							<td className="hidden px-4 py-3 text-right whitespace-nowrap text-muted-foreground sm:table-cell">
								{formatRange(p.refLow, p.refHigh, data.unit)}
							</td>
							<td className="px-4 py-3">
								<FlagChip flag={p.flag} refLow={p.refLow} refHigh={p.refHigh} />
							</td>
							<td className="hidden px-4 py-3 md:table-cell">
								<Source point={p} />
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</Card>
	);
}

/**
 * A member's own marker converts nothing, so readings in another unit than
 * the plotted one are listed here, never drawn on the same axis.
 */
function Excluded({ data }: { data: MarkerHistory }) {
	const n = data.excluded.length;
	const rows = [...data.excluded].reverse();
	return (
		<section className="flex flex-col gap-2">
			<h3 className="text-sm font-medium text-muted-foreground">
				{n === 1
					? "1 reading in another unit isn't plotted"
					: `${n} readings in another unit aren't plotted`}
			</h3>
			<Card className="gap-0 rounded-3xl py-0 text-sm tabular-nums">
				<ul className="divide-y">
					{rows.map((p, i) => (
						<li
							// biome-ignore lint/suspicious/noArrayIndexKey: readings may repeat
							key={`${p.documentId}-${p.collectedAt}-${i}`}
							className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3"
						>
							<span>{dateLabel(p.collectedAt)}</span>
							<span className="font-medium">
								{formatValue(p.value, p.unit)} {p.unit ?? "(no unit)"}
							</span>
							<Link
								to="/records/$documentId"
								params={{ documentId: p.documentId }}
								className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
							>
								Open the document
							</Link>
						</li>
					))}
				</ul>
			</Card>
		</section>
	);
}

function Source({ point, className }: { point: Point; className?: string }) {
	return (
		<Link
			to="/records/$documentId"
			params={{ documentId: point.documentId }}
			aria-label={`Open the report this came from (“${point.label}”)`}
			className={cn(
				"inline-flex h-5 w-fit max-w-full items-center gap-1 rounded-full bg-muted px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground",
				className,
			)}
		>
			<FileText aria-hidden className="size-3 shrink-0" strokeWidth={2.5} />
			<span className="truncate">{point.label}</span>
		</Link>
	);
}
