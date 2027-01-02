import { differenceInCalendarDays } from "date-fns";
import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import {
	Area,
	CartesianGrid,
	ComposedChart,
	Line,
	XAxis,
	YAxis,
} from "recharts";
import {
	type ChartConfig,
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "@/components/ui/chart";
import { t } from "@/i18n";
import { formatDate } from "@/i18n/format";
import type { Stat } from "@/lib/home";
import type { Reading } from "@/lib/metrics";
import { cn } from "@/lib/utils";
import type { HomeData } from "./use-home";

/** The card every tile on the metric and Documents pages is. */
export const tile =
	"h-full gap-0 rounded-3xl py-0 transition-colors hover:bg-muted/40";
/** A row in a card of rows: its highlight is inset, like a menu item's. */
export const listRow =
	"flex items-center gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-muted/50";

export const stat = (d: HomeData, key: Stat["key"]) =>
	d.stats.find((s) => s.key === key);

// ---- tiles ----------------------------------------------------------------

export function Title({
	icon: Icon,
	tone,
	children,
}: {
	icon: LucideIcon;
	tone: string;
	children: ReactNode;
}) {
	return (
		<div className="flex items-center justify-between gap-2">
			<span className="flex items-center gap-2 font-medium">
				<Icon className={cn("size-4 shrink-0", tone)} />
				{children}
			</span>
			<ChevronRight aria-hidden className="size-4 shrink-0" />
		</div>
	);
}

/** The big number, as the metric cards set it. */
export function Big({ value, unit }: { value: string; unit?: string }) {
	return (
		<div className="flex items-baseline gap-1">
			<span className="text-4xl font-semibold tracking-tight tabular-nums">
				{value}
			</span>
			{unit && <span className="text-lg font-semibold">{unit}</span>}
		</div>
	);
}

export const Line1 = ({ children }: { children: ReactNode }) => (
	<p className="text-sm text-muted-foreground">{children}</p>
);

export type Point = { t: number; value: number; band?: [number, number] };

/** The last `days` days of one entity, newest last. */
export function recent(
	series: Reading[] | undefined,
	days: number,
	today: Date,
): Point[] {
	return (series ?? [])
		.filter((r) => differenceInCalendarDays(today, r.date) < days)
		.map((r) => ({ t: r.date.getTime(), value: r.value }));
}

/** First date flush left, last flush right: under where the line starts and ends. */
function EdgeTick(props: {
	x?: number | string;
	y?: number | string;
	index?: number;
	payload?: { value: number };
}) {
	const { index = 0, payload } = props;
	return (
		<text
			x={Number(props.x ?? 0)}
			y={Number(props.y ?? 0) + 10}
			textAnchor={index === 0 ? "start" : "end"}
			className="fill-muted-foreground text-xs"
		>
			{payload ? formatDate(payload.value, "dayMonth") : ""}
		</text>
	);
}

/** A tile's chart, drawn the way the metric page draws its own. */
export function TileChart({
	points,
	label,
	color,
	band,
	minSpan,
}: {
	points: Point[];
	label: string;
	color: string;
	band?: boolean;
	/** The smallest range the axis may zoom to: a one-unit wobble is not a spike. */
	minSpan: number;
}) {
	const config = {
		value: { label, color },
		band: { label: t("home.balancedRange"), color: "var(--chart-1)" },
	} satisfies ChartConfig;
	if (points.length < 2) return <div className="h-[100px] sm:h-[120px]" />;
	const first = (points[0] as Point).t;
	const last = (points.at(-1) as Point).t;
	const values = points.flatMap((p) => [p.value, ...(p.band ?? [])]);
	const lo = Math.min(...values);
	const hi = Math.max(...values);
	const mid = (hi + lo) / 2;
	const half = Math.max(hi - lo, minSpan) / 2;
	const domain: [number, number] = [mid - half * 1.15, mid + half * 1.15];
	return (
		<ChartContainer config={config} className="h-[100px] w-full sm:h-[120px]">
			<ComposedChart data={points} margin={{ left: 0, right: 0, top: 4 }}>
				<CartesianGrid vertical={false} />
				<YAxis hide domain={domain} />
				<XAxis
					dataKey="t"
					type="number"
					scale="time"
					domain={[first, last]}
					ticks={[first, last]}
					interval={0}
					tick={EdgeTick}
					tickLine={false}
					axisLine={false}
					tickMargin={6}
					tickFormatter={(t: number) => formatDate(t, "dayMonth")}
				/>
				<ChartTooltip
					cursor={false}
					content={
						<ChartTooltipContent
							labelFormatter={(_, p) =>
								formatDate(p[0]?.payload.t ?? 0, "weekdayDayMonth")
							}
						/>
					}
				/>
				{band && (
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
				<Line
					dataKey="value"
					type="monotone"
					stroke="var(--color-value)"
					strokeWidth={2}
					dot={false}
					connectNulls
					isAnimationActive={false}
				/>
			</ComposedChart>
		</ChartContainer>
	);
}
