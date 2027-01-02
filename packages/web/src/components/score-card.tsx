import { cn } from "cn";
import type { ComponentType, CSSProperties, ReactNode } from "react";
import { t } from "@/i18n";

/**
 * A score card, as Withings draws them on its home screen (home's top
 * row): a ring filled to a 0–1 score around an icon, the title in the
 * card's colour, and the value with a small unit, after a small round badge
 * (the trend arrow).
 *
 * The card's container is the page's (a link): give it `scoreCardClass`.
 * `color` is any CSS colour: the ring's stroke and, through `currentColor`, its tint and the title's ink (or give
 * that ink as a class, `toneClass`).
 */

export const scoreCardClass =
	"flex h-full flex-col gap-3 rounded-2xl border bg-card p-3";

export function ScoreCardContent({
	icon: Icon,
	title,
	value,
	unit,
	ring,
	color,
	toneClass,
	badge,
	detail,
}: {
	icon: ComponentType<{ className?: string }>;
	title: ReactNode;
	/** Null: no data (a dashed ring, "No data", nothing filled). */
	value: ReactNode | null;
	unit?: ReactNode;
	/** 0–1: how far round the ring is filled. */
	ring: number;
	color: string;
	/** A text-colour class for the tint and the title, instead of `color`. */
	toneClass?: string;
	/** Before the value, in a small dark disc: an icon, with words for screen readers. */
	badge?: ReactNode;
	/** A muted line under the value, for context. */
	detail?: ReactNode;
}) {
	const empty = value === null;
	const tone = toneClass ? undefined : { color };
	return (
		<>
			<Ring
				value={empty ? 0 : ring}
				stroke={color}
				className={empty ? "text-muted-foreground" : toneClass}
				style={empty ? undefined : tone}
			>
				<Icon className="size-4" />
			</Ring>
			<div className="flex flex-col gap-1">
				<span
					className={cn("text-sm font-medium", !empty && toneClass)}
					style={empty ? undefined : tone}
				>
					{title}
				</span>
				{empty ? (
					<span className="flex items-center gap-1 text-sm text-muted-foreground">
						<span className="size-4 rounded-full border-2 border-dashed border-muted-foreground/50" />
						{t("home.noData")}
					</span>
				) : (
					<span className="flex items-center gap-1 tabular-nums">
						{badge && (
							<span className="grid size-4 place-items-center rounded-full bg-foreground text-background">
								{badge}
							</span>
						)}
						{value}
						{unit !== undefined && (
							<span className="text-xs text-muted-foreground">{unit}</span>
						)}
					</span>
				)}
				{detail && (
					<span className="line-clamp-2 text-xs text-muted-foreground">
						{detail}
					</span>
				)}
			</div>
		</>
	);
}

/** Withings' ring: a tinted disc with an arc from the top, clockwise. */
export function Ring({
	value,
	stroke,
	className,
	style,
	children,
}: {
	value: number;
	stroke: string;
	className?: string;
	style?: CSSProperties;
	children: ReactNode;
}) {
	const size = 40;
	const r = 18;
	const length = 2 * Math.PI * r;
	return (
		<span
			className={cn("relative grid size-10 place-items-center", className)}
			style={style}
		>
			<svg
				width={size}
				height={size}
				className="absolute inset-0 -rotate-90"
				aria-hidden
			>
				<circle cx={20} cy={20} r={r} className="fill-current opacity-10" />
				<circle
					cx={20}
					cy={20}
					r={r}
					fill="none"
					stroke={stroke}
					strokeWidth={3}
					strokeLinecap="round"
					strokeDasharray={`${Math.min(Math.max(value, 0), 1) * length} ${length}`}
				/>
			</svg>
			<span className="relative">{children}</span>
		</span>
	);
}
