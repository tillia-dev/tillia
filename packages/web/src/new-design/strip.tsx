import { Link } from "@tanstack/react-router";
import { ArrowRight, X } from "lucide-react";
import {
	type CSSProperties,
	type ReactNode,
	useEffect,
	useLayoutEffect,
	useRef,
} from "react";
import { useIsMobile } from "@/hooks/use-mobile";
import { t } from "@/i18n";
import { calendar } from "./calendar";
import { type Ctx, ink, rules, unroll } from "./draw";
import { thread, usePeek, useThread, type View } from "./engine";
import { dayKeys, usePinch, useScrub } from "./scrub";
import { full, stretch, tag } from "./time";

/** A canvas that redraws with the thread, sharp on any screen. */
export function useCanvas(
	draw: (g: Ctx, v: View, h: number) => void,
	h: number,
	width?: number,
) {
	const ref = useRef<HTMLCanvasElement>(null);
	const latest = useRef(draw);
	useLayoutEffect(() => {
		latest.current = draw;
		thread.redraw();
	});
	useEffect(() => {
		const el = ref.current;
		const g = el?.getContext("2d");
		if (!el || !g) return;
		// Lanes out of sight wait: All data has fifty of them.
		let near = true;
		const seen = new IntersectionObserver(
			([entry]) => {
				near = entry?.isIntersecting ?? true;
				if (near) thread.redraw();
			},
			{ rootMargin: "2400px" },
		);
		seen.observe(el);
		const stop = thread.onFrame((v) => {
			if (!near) return;
			const w = width ?? v.W;
			const dpr = Math.min(3, window.devicePixelRatio || 1);
			if (
				el.width !== Math.round(w * dpr) ||
				el.height !== Math.round(h * dpr)
			) {
				el.width = Math.round(w * dpr);
				el.height = Math.round(h * dpr);
				el.style.width = `${w}px`;
				el.style.height = `${h}px`;
			}
			g.setTransform(dpr, 0, 0, dpr, 0, 0);
			g.clearRect(0, 0, w, h);
			if (w > 0) latest.current(g, v, h);
		});
		return () => {
			seen.disconnect();
			stop();
		};
	}, [h, width]);
	return ref;
}

/**
 * Lanes on the shared axis, with the stem standing through all of them. The
 * stem, the picked stretch and the mouse's line are drawn once, behind the
 * lanes, so they never break between two of them.
 */
export function Strip({
	children,
	label,
	className = "",
	averaged = true,
}: {
	children: ReactNode;
	label: string;
	/** Whether its figures average a picked stretch, rather than add it up. */
	averaged?: boolean;
	className?: string;
}) {
	const phone = useIsMobile();
	const strip = useRef<HTMLElement>(null);
	usePinch(strip);
	const stem = useRef<HTMLDivElement>(null);
	const band = useRef<HTMLDivElement>(null);
	const ghost = useRef<HTMLDivElement>(null);
	useEffect(
		() =>
			thread.onFrame((v) => {
				if (stem.current)
					stem.current.style.transform = `translateX(${v.N - 0.75}px)`;
				if (band.current) {
					const on = v.len > 1.02;
					const a = Math.max(-4, v.x(v.to + 1 - v.len));
					const b = Math.min(v.W, v.x(v.to + 1));
					band.current.style.opacity = on ? "1" : "0";
					band.current.style.transform = `translateX(${a}px)`;
					band.current.style.width = `${Math.max(0, b - a)}px`;
				}
				if (ghost.current) {
					ghost.current.style.opacity = v.hover === null ? "0" : "1";
					if (v.hover !== null)
						ghost.current.style.transform = `translateX(${v.x(v.hover + 0.5) - 0.5}px)`;
				}
			}),
		[],
	);
	return (
		<section ref={strip} aria-label={label} className={`b-strip ${className}`}>
			<div className="b-under" aria-hidden>
				<div ref={band} className="b-band" />
				<div ref={ghost} className="b-ghost" />
				<div ref={stem} className="b-stem" />
			</div>
			{phone ? (
				<Dates averaged={averaged} />
			) : (
				<StripHead averaged={averaged} />
			)}
			{children}
		</section>
	);
}

/** Which day the figures beside the lanes are of. */
function StripHead({ averaged }: { averaged: boolean }) {
	return (
		<div className="b-strip-head">
			<Tag averaged={averaged} />
		</div>
	);
}

function Tag({ averaged }: { averaged: boolean }) {
	const { day, from, len, peeking } = usePeek();
	return (
		<p className="b-tag" data-peek={peeking || undefined}>
			{len > 1 ? (
				averaged ? (
					t.rich("lanes.strip.average", {
						stretch: stretch(from, day),
						wide: (chunks) => <span className="b-wide">{chunks}</span>,
					})
				) : (
					<>
						<span className="b-wide">{stretch(from, day)}</span>
						<span className="b-slim">{t("common.days", { n: len })}</span>
					</>
				)
			) : (
				tag(day)
			)}
		</p>
	);
}

const DATES = 46;

/** On a phone there's no ruler: the dates stay over the lanes, and move with
 *  them. For a screen reader or keyboard, this is the day's slider. */
function Dates({ averaged }: { averaged: boolean }) {
	const { day, today, first } = useThread();
	const hit = useRef<HTMLDivElement>(null);
	useScrub(hit);
	const canvas = useCanvas((g, v) => {
		const c = ink();
		calendar(g, v, {
			color: c.ink,
			upper: 12,
			lower: 31,
			base: DATES,
			tall: 0.45,
			inset: 16,
			// The day's own tag stands right of the stem.
			clear: (x, w) => x + w < v.N - 10,
		});
		g.fillStyle = c.ink;
		g.fillRect(v.N - 0.75, DATES - 5, 1.5, 5);
	}, DATES);
	return (
		<div className="b-dates">
			<div
				ref={hit}
				className="b-dates-hit"
				role="slider"
				tabIndex={0}
				aria-label={t("lanes.strip.day")}
				aria-valuemin={first}
				aria-valuemax={today}
				aria-valuenow={day}
				aria-valuetext={full(day)}
				onKeyDown={dayKeys}
			>
				<canvas ref={canvas} aria-hidden />
				<Tag averaged={averaged} />
			</div>
			<Way />
		</div>
	);
}

/** Closes the stretch, or comes back to today. */
export function Way() {
	const { day, from, len, today } = useThread();
	if (len > 1)
		return (
			<button
				type="button"
				className="b-way"
				aria-label={t("lanes.strip.closeStretch", {
					stretch: stretch(from, day),
				})}
				onClick={() => thread.setLen(1)}
			>
				{t("common.days", { n: len })}
				<X aria-hidden />
			</button>
		);
	if (day === today) return null;
	return (
		<button
			type="button"
			className="b-way"
			onClick={() => thread.go(today, 200)}
		>
			{t("common.today")}
			<ArrowRight aria-hidden />
		</button>
	);
}

/** A heading between lanes. */
export function Group({ children }: { children: ReactNode }) {
	return <h2 className="b-group">{children}</h2>;
}

/** One signal on the strip: its name, its marks, and its figure. */
export function Lane({
	name,
	unit,
	to,
	h,
	tall,
	draw,
	figure,
	onTap,
	className = "",
	style,
}: {
	name: ReactNode;
	unit?: ReactNode;
	to?: string | undefined;
	/** Its height on a phone and, when different, from a tablet up. */
	h: number;
	tall?: number;
	draw: (g: Ctx, v: View, h: number) => void;
	figure?: ReactNode;
	onTap?: (day: number, y: number) => boolean;
	className?: string;
	style?: CSSProperties;
}) {
	const phone = useIsMobile();
	const height = phone ? h : (tall ?? h);
	const canvas = useCanvas((g, v, high) => {
		g.save();
		rules(g, v, high);
		unroll(g, v, high);
		draw(g, v, high);
		g.restore();
	}, height);
	const plot = useRef<HTMLDivElement>(null);
	useScrub(plot, onTap ? { onTap } : {});
	const title = (
		<>
			{name}
			{unit && <span className="b-lane-unit">{unit}</span>}
		</>
	);
	return (
		<div className={`b-lane ${className}`} style={style}>
			<h3 className="b-lane-name">
				{to ? <Link to={to as "/home"}>{title}</Link> : title}
			</h3>
			<div ref={plot} className="b-plot" style={{ height }}>
				<canvas ref={canvas} aria-hidden />
			</div>
			<div className="b-fig">{figure}</div>
		</div>
	);
}

/** A figure whose digits roll to their next value. */
export function Roll({ value }: { value: string }) {
	const chars = [...value];
	return (
		<span className="b-roll">
			<span className="sr-only">{value}</span>
			<span aria-hidden className="b-roll-in">
				{chars.map((ch, i) => {
					// Counted from the right: units stay units when a digit joins.
					const key = chars.length - i;
					if (!/\d/.test(ch))
						return (
							<span
								key={`c${key}`}
								className={/\p{L}/u.test(ch) ? "b-roll-letter" : undefined}
							>
								{/\s/.test(ch) ? "\u2009" : ch}
							</span>
						);
					return (
						<span key={`d${key}`} className="b-digit">
							<span style={{ transform: `translateY(${-Number(ch) * 10}%)` }}>
								{"0123456789".split("").map((d) => (
									<span key={d}>{d}</span>
								))}
							</span>
						</span>
					);
				})}
			</span>
		</span>
	);
}

export type Side = "above" | "below" | "within" | null;

/** A lane's figure: the number, its unit, and one line about it. */
export function Figure({
	value,
	unit,
	note,
	side,
	big = false,
	none = t("lanes.strip.noReading"),
}: {
	value: string | null;
	unit?: string | undefined;
	note?: ReactNode;
	side?: Side;
	big?: boolean;
	/** What an empty day is called. */
	none?: string;
}) {
	return (
		<>
			<p
				className={`b-val ${big ? "b-val-big" : ""}`}
				data-long={(value && value.length > 5) || undefined}
			>
				{value === null ? (
					<span className="b-none">{none}</span>
				) : (
					<>
						<Roll value={value} />
						{unit && <span className="b-unit">{unit}</span>}
					</>
				)}
			</p>
			<p className="b-note">
				{side === "above" || side === "below" ? (
					<svg
						viewBox="0 0 10 10"
						className="b-wedge"
						data-side={side}
						aria-hidden="true"
					>
						<path d="M5 1L9.4 8.6H.6Z" />
					</svg>
				) : null}
				{note}
			</p>
		</>
	);
}
