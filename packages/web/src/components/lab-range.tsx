import { ArrowDown, ArrowUp, Check, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { type Flag, flagInfo, formatRange, rangeBar } from "@/lib/labs";
import { cn } from "@/lib/utils";

/**
 * Where a result sits against the lab's range, in words with an icon: amber
 * outside it, neutral within, and nothing at all without a range. Never red:
 * a value just outside a lab's range is usually nothing, and the wording
 * says what it is.
 */
export function FlagChip({
	flag,
	refLow,
	refHigh,
	className,
}: {
	flag: Flag | null;
	refLow: number | null;
	refHigh: number | null;
	className?: string;
}) {
	const info = flagInfo(flag, refLow, refHigh);
	if (!info) return null;
	const Icon =
		info.direction === "low"
			? ArrowDown
			: info.direction === "high"
				? ArrowUp
				: Check;
	return (
		<FlagPill icon={Icon} tone={info.tone} className={className}>
			{info.label}
		</FlagPill>
	);
}

/** The chip itself: an icon and words, amber or neutral. */
export function FlagPill({
	icon: Icon,
	tone,
	className,
	children,
}: {
	icon: LucideIcon;
	tone: "neutral" | "amber";
	className?: string;
	children: ReactNode;
}) {
	return (
		<span
			className={cn(
				"inline-flex h-5 w-fit shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap",
				tone === "amber"
					? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
					: "bg-muted text-muted-foreground",
				className,
			)}
		>
			<Icon aria-hidden className="size-3" strokeWidth={2.5} />
			{children}
		</span>
	);
}

/**
 * The lab's range as three pills on a track, below, within, above, with the
 * value's marker over them. A value further out than the track shows is
 * pinned to its end, and the end says so with an arrow. No range, no bar.
 */
export function RangeBar({
	value,
	refLow,
	refHigh,
	unit,
	className,
}: {
	value: number;
	refLow: number | null;
	refHigh: number | null;
	unit?: string | null;
	className?: string;
}) {
	const bar = rangeBar(value, refLow, refHigh);
	if (!bar) return null;
	const [from, to] = bar.band;
	const pills = [
		{ start: 0, end: from, within: false },
		{ start: from, end: to, within: true },
		{ start: to, end: 100, within: false },
	].filter((p) => p.end > p.start);
	return (
		<div
			className={cn("relative pt-3", className)}
			role="img"
			aria-label={`Lab range ${formatRange(refLow, refHigh, unit)}${
				bar.beyond ? `; the value is far ${bar.beyond} it` : ""
			}`}
		>
			{/* A triangle with rounded corners: a thick round-joined stroke. */}
			<svg
				aria-hidden
				viewBox="0 0 14 12"
				className="absolute top-0 h-3 w-3.5 -translate-x-1/2 text-foreground"
				style={{ left: `${bar.dot}%` }}
			>
				<path
					d="M3 3h8L7 9z"
					fill="currentColor"
					stroke="currentColor"
					strokeWidth="3"
					strokeLinejoin="round"
				/>
			</svg>
			<div aria-hidden className="relative h-2">
				{pills.map((p) => (
					<span
						key={p.start}
						className={cn(
							"absolute inset-y-0 rounded-full",
							p.within
								? "bg-emerald-600/70 dark:bg-emerald-500/60"
								: "bg-muted",
						)}
						// A 4px gap between pills, none at the track's ends.
						style={{
							left: p.start === 0 ? 0 : `calc(${p.start}% + 2px)`,
							right: p.end === 100 ? 0 : `calc(${100 - p.end}% + 2px)`,
						}}
					/>
				))}
			</div>
			{bar.beyond && (
				<span
					aria-hidden
					className={cn(
						"absolute -bottom-0.5 text-[10px] leading-none font-bold text-muted-foreground",
						bar.beyond === "above" ? "-right-3" : "-left-3",
					)}
				>
					{bar.beyond === "above" ? "›" : "‹"}
				</span>
			)}
		</div>
	);
}

/** A small line of the past values, oldest to newest; nothing for one. */
export function Sparkline({
	values,
	className,
}: {
	values: number[];
	className?: string;
}) {
	if (values.length < 2) return null;
	const min = Math.min(...values);
	const max = Math.max(...values);
	const w = 100;
	const h = 28;
	const points = values
		.map((v, i) => {
			const x = (i / (values.length - 1)) * w;
			const y = h - 2 - ((v - min) / (max - min || 1)) * (h - 4);
			return `${x.toFixed(1)},${y.toFixed(1)}`;
		})
		.join(" ");
	return (
		<svg
			aria-hidden
			viewBox={`0 0 ${w} ${h}`}
			preserveAspectRatio="none"
			className={cn("h-7 w-full text-primary", className)}
		>
			<polyline
				points={points}
				fill="none"
				stroke="currentColor"
				strokeWidth={1.5}
				vectorEffect="non-scaling-stroke"
				strokeLinejoin="round"
				strokeLinecap="round"
			/>
		</svg>
	);
}
