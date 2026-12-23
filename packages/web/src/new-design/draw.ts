/** The marks every lane is made of, on a canvas, in the theme's colours. */
import { niceTicks } from "@/lib/ticks";
import { hourly, past, smooth, thread, type View } from "./engine";
import { type Bin, LEVELS, type Level, type Series } from "./series";
import { monday, monthStart } from "./time";

export type Ctx = CanvasRenderingContext2D;

const NAMES = [
	"paper",
	"sheet",
	"ink",
	"soft",
	"faint",
	"line",
	"sky",
	"skypale",
	"roof",
	"grass",
	"leaf",
	"meadow",
	"straw",
	"plum",
	"berry",
	"teal",
	"stone",
	"deep",
	"light",
	"rem",
	"awake",
	"ground",
	"onground",
	"daisy",
	"petal",
] as const;
export type Ink = (typeof NAMES)[number];

let inks: Record<Ink, string> | undefined;
export function ink(): Record<Ink, string> {
	if (!inks) {
		const style = getComputedStyle(document.documentElement);
		inks = Object.fromEntries(
			NAMES.map((n) => [n, style.getPropertyValue(`--b-${n}`).trim()]),
		) as Record<Ink, string>;
	}
	return inks;
}
export function forgetInks() {
	inks = undefined;
}

/** The three resolutions fade into one another as the thread is zoomed. */
export function weights(v: View): Record<Level, number> {
	const day = past(v, "weeks");
	const month = 1 - past(v, "months");
	return { day, month, week: Math.max(0, 1 - day - month) };
}
/** The level that reads as "the" resolution right now. */
export const levelOf = (ppd: number): Level =>
	ppd > 4.2 ? "day" : ppd > 0.8 ? "week" : "month";

const edges = (v: View, pad = 1) =>
	[v.at - v.N / v.ppd - pad, v.at + (v.W - v.N) / v.ppd + pad] as const;

/** Bins that touch the view, found by bisection: histories are long. */
export function visible(bins: Bin[], v: View): Bin[] {
	const [lo, hi] = edges(v, bins[0] ? bins[0].end - bins[0].start + 1 : 1);
	let a = 0;
	let b = bins.length;
	while (a < b) {
		const m = (a + b) >> 1;
		if ((bins[m]?.end ?? 0) < lo) a = m + 1;
		else b = m;
	}
	let z = a;
	while (z < bins.length && (bins[z]?.start ?? 0) <= hi) z++;
	return bins.slice(a, z);
}

/* Scales */

/** A vertical scale that eases to whatever fits what's in view. */
export class Fit {
	lo = Number.NaN;
	hi = Number.NaN;
	ticks: number[] = [];
	to(lo: number, hi: number, ticks: number[] = []) {
		this.ticks = ticks;
		if (Number.isNaN(this.lo)) {
			this.lo = lo;
			this.hi = hi;
			return;
		}
		const size = hi - lo || 1;
		if (
			Math.abs(this.lo - lo) / size < 0.004 &&
			Math.abs(this.hi - hi) / size < 0.004
		) {
			this.lo = lo;
			this.hi = hi;
			return;
		}
		this.lo += (lo - this.lo) * 0.2;
		this.hi += (hi - this.hi) * 0.2;
		thread.keep();
	}
}
export type Y = (value: number) => number;
export const scale =
	(fit: Fit, top: number, bottom: number): Y =>
	(value) =>
		bottom - ((value - fit.lo) / (fit.hi - fit.lo || 1)) * (bottom - top);

/** Round bounds around what is in view, at least `least` tall. */
export function bounds(
	min: number,
	max: number,
	least: number,
	count = 3,
	tight = false,
): { lo: number; hi: number; ticks: number[] } {
	const spare = Math.max(0, least - (max - min)) / 2;
	const lo = min >= 0 ? Math.max(0, min - spare) : min - spare;
	const nice = niceTicks(lo, max + spare, count);
	if (tight && nice) {
		// A small lane spends its height on the data, not on round ends.
		const pad = (max + spare - lo) * 0.06;
		const [a, b] = [lo - pad, max + spare + pad];
		const inside = nice.ticks.filter((t) => t >= a && t <= b);
		return {
			lo: a,
			hi: b,
			ticks: inside.length > 2 ? [inside[0] ?? a, inside.at(-1) ?? b] : inside,
		};
	}
	return nice
		? { lo: nice.domain[0], hi: nice.domain[1], ticks: nice.ticks }
		: { lo: 0, hi: 1, ticks: [] };
}

/* Text */

const font = (size: number, weight = 400) =>
	`${weight} ${size}px Figtree, "Figtree fallback", system-ui, sans-serif`;

export function write(
	g: Ctx,
	text: string,
	x: number,
	y: number,
	o: {
		color?: string;
		size?: number;
		weight?: number;
		align?: CanvasTextAlign;
		/** Paper around the letters, over marks. */
		halo?: string | null;
		base?: CanvasTextBaseline;
	} = {},
) {
	const c = ink();
	g.font = font(o.size ?? 11, o.weight ?? 400);
	g.textAlign = o.align ?? "left";
	g.textBaseline = o.base ?? "middle";
	if (o.halo !== null) {
		g.lineWidth = 4;
		g.lineJoin = "round";
		g.strokeStyle = o.halo ?? c.paper;
		g.strokeText(text, x, y);
	}
	g.fillStyle = o.color ?? c.soft;
	g.fillText(text, x, y);
}
export function measure(g: Ctx, text: string, size = 11, weight = 400) {
	g.font = font(size, weight);
	return g.measureText(text).width;
}

/* Shapes */

export function box(
	g: Ctx,
	x: number,
	y: number,
	w: number,
	h: number,
	r: number | [number, number, number, number] = 2,
) {
	const cap = Math.max(0, Math.min(w, h) / 2);
	g.beginPath();
	g.roundRect(
		x,
		y,
		Math.max(w, 0.75),
		Math.max(h, 0),
		Array.isArray(r) ? r.map((n) => Math.min(n, cap)) : Math.min(r, cap),
	);
}

/** The identity's flower, `r` from its middle to a petal's tip. */
export function flower(
	g: Ctx,
	x: number,
	y: number,
	r: number,
	petal: string,
	turn = 0,
	outline?: string,
) {
	g.save();
	g.translate(x, y);
	g.scale(r / 30, r / 30);
	g.rotate(turn);
	g.beginPath();
	for (let i = 0; i < 8; i++) {
		g.save();
		g.rotate((i * Math.PI) / 4);
		g.moveTo(7.5, -17);
		g.ellipse(0, -17, 7.5, 13, 0, 0, Math.PI * 2);
		g.restore();
	}
	if (outline) {
		g.strokeStyle = outline;
		g.lineWidth = (2.6 * 30) / r;
		g.stroke();
	}
	g.fillStyle = petal;
	g.fill();
	g.beginPath();
	g.arc(0, 0, 8.5, 0, Math.PI * 2);
	g.fillStyle = ink().daisy;
	g.fill();
	g.restore();
}

/** Up or down: a reading outside its range never relies on colour alone. */
export function wedge(g: Ctx, x: number, y: number, r: number, up: boolean) {
	const s = up ? -1 : 1;
	g.beginPath();
	g.moveTo(x, y + s * r);
	g.lineTo(x + r * 0.95, y - s * r * 0.75);
	g.lineTo(x - r * 0.95, y - s * r * 0.75);
	g.closePath();
}

/* The lanes' shared parts */

/** Opens out from the stem while the page draws itself in. */
export function unroll(g: Ctx, v: View, h: number) {
	if (v.reveal >= 1) return;
	const e = 1 - (1 - v.reveal) ** 3;
	g.beginPath();
	g.rect(v.N - v.N * e, -20, v.N * e + (v.W - v.N) * e, h + 40);
	g.clip();
}

/** The hours slept, tinted through every lane once hours can be read. */
let asleep: { start: number; end: number }[] = [];
export function setAsleep(nights: { start: number; end: number }[]) {
	asleep = nights;
}

/** Hairlines on the same boundaries the ruler numbers. */
export function rules(g: Ctx, v: View, h: number) {
	const c = ink();
	const [lo, hi] = edges(v);
	const months = 1 - smooth(v.ppd, 14, 30);
	const mondays = smooth(v.ppd, 5, 12) * (1 - hourly(v));
	const days = hourly(v);
	const line = (d: number, a: number) => {
		if (a <= 0.02) return;
		g.globalAlpha = a;
		g.fillRect(Math.round(v.x(d)), 0, 1, h);
	};
	const near = hourly(v);
	if (near > 0) {
		g.fillStyle = c.skypale;
		g.globalAlpha = near * 0.42;
		for (const n of asleep)
			g.fillRect(v.x(n.start), 0, (n.end - n.start) * v.ppd, h);
		g.globalAlpha = 1;
	}
	g.fillStyle = c.line;
	if (mondays > 0) for (let d = monday(lo); d < hi; d += 7) line(d, mondays);
	if (days > 0) for (let d = Math.floor(lo); d < hi; d++) line(d, days);
	if (v.ppd > 1.1)
		for (let d = monthStart(lo); d < hi; d = monthStart(d, 1))
			line(d, Math.max(months, 0.5));
	else
		for (let d = monthStart(lo); d < hi; d = monthStart(d, 1))
			if (new Date(d * 864e5).getUTCMonth() === 0) line(d, 1);
	g.globalAlpha = 1;
}

export type LineOptions = {
	color: string;
	fit: Fit;
	/** The least the scale spans, so noise isn't drawn as drama. */
	least: number;
	top: number;
	bottom: number;
	/** Shade the usual range: worked out from the series, or two given ones. */
	band?: "usual" | [Series, Series] | undefined;
	/** The longest gap a line may cross, in days. */
	bridge?: number;
	weight?: number;
	/** Another series on the same scale: blood pressure's lower number. */
	pair?: Series | undefined;
	bead?: boolean;
	ticks?: number;
	/** Extra values the scale must include. */
	include?: number[];
	alpha?: number;
	/** Leave out the soft spread behind weeks and months. */
	bare?: boolean;
	/** Keep the scale as it is: another line on it decides. */
	follow?: boolean;
};

const outside = (s: Series, day: number, value: number) => {
	const u = s.usual(day);
	return u ? (value > u.hi ? 1 : value < u.lo ? -1 : 0) : 0;
};

/** A line lane: days as beads, weeks and months as a line in its spread. */
export function line(g: Ctx, v: View, s: Series, o: LineOptions): Y {
	const c = ink();
	const w = weights(v);
	const main = levelOf(v.ppd);
	const all = [s, ...(o.pair ? [o.pair] : [])];
	if (!o.follow) {
		let min = Number.POSITIVE_INFINITY;
		let max = Number.NEGATIVE_INFINITY;
		for (const one of all)
			for (const b of visible(one.bins(main), v)) {
				if (b.min < min) min = b.min;
				if (b.max > max) max = b.max;
			}
		for (const n of o.include ?? []) {
			min = Math.min(min, n);
			max = Math.max(max, n);
		}
		if (min <= max) {
			const b = bounds(
				min,
				max,
				o.least,
				Math.max(3, o.ticks ?? 3),
				(o.ticks ?? 3) < 4,
			);
			o.fit.to(b.lo, b.hi, b.ticks);
		} else if (Number.isNaN(o.fit.lo)) return () => o.bottom;
	}
	const y = scale(o.fit, o.top, o.bottom);
	const alpha = o.alpha ?? 1;

	if (o.band) {
		const [lo, hi] = edges(v, 8);
		const pts: { x: number; lo: number; hi: number }[] = [];
		const step = v.ppd < 2 ? 14 : 7;
		const start = Math.floor(lo / step) * step;
		for (let d = start; d <= hi + step; d += step) {
			const day = Math.min(d, s.last);
			let r: { lo: number; hi: number } | null = null;
			if (o.band === "usual") r = s.usual(day);
			else {
				const a = o.band[0].latest(day, 7);
				const z = o.band[1].latest(day, 7);
				r = a && z ? { lo: a.value, hi: z.value } : null;
			}
			if (r && d <= s.last + step)
				pts.push({
					x: v.x(Math.min(d, s.last + 1)),
					lo: y(r.lo),
					hi: y(r.hi),
				});
		}
		if (pts.length > 1) {
			g.beginPath();
			pts.forEach((p, i) => {
				if (i) g.lineTo(p.x, p.hi);
				else g.moveTo(p.x, p.hi);
			});
			for (const p of pts.toReversed()) g.lineTo(p.x, p.lo);
			g.closePath();
			g.globalAlpha = 0.34;
			g.fillStyle = c.meadow;
			g.fill();
			g.globalAlpha = 1;
		}
	}

	for (const one of all)
		for (const level of LEVELS) {
			const a = w[level] * alpha;
			if (a < 0.02) continue;
			const bins = visible(one.bins(level), v);
			const size = level === "day" ? 1 : level === "week" ? 7 : 31;
			const reach =
				level === "day" ? (o.bridge ?? 3) : Math.max(o.bridge ?? 0, size * 2.2);
			// Gaps longer than the bridge break the line: missing is missing.
			const runs: Bin[][] = [];
			for (const b of bins) {
				const run = runs.at(-1);
				const before = run?.at(-1);
				if (run && before && b.start - before.start <= reach) run.push(b);
				else runs.push([b]);
			}
			const mid = (b: Bin) => v.x((b.start + b.end) / 2);
			if (level !== "day" && !o.bare) {
				g.globalAlpha = a * 0.2;
				g.fillStyle = o.color;
				for (const run of runs) {
					g.beginPath();
					run.forEach((b, i) => {
						if (i) g.lineTo(mid(b), y(b.max));
						else g.moveTo(mid(b), y(b.max));
					});
					for (const b of run.toReversed()) g.lineTo(mid(b), y(b.min));
					g.closePath();
					g.fill();
				}
			}
			g.globalAlpha = a;
			g.strokeStyle = o.color;
			g.lineWidth = (o.weight ?? 1.75) * (level === "day" ? 1 : 1.2);
			g.lineJoin = "round";
			g.lineCap = "round";
			for (const run of runs) {
				g.beginPath();
				run.forEach((b, i) => {
					if (i) g.lineTo(mid(b), y(b.mean));
					else g.moveTo(mid(b), y(b.mean));
				});
				g.stroke();
			}
			if (level === "day" && v.ppd > 9) {
				const r = Math.min(3.6, v.ppd / 7);
				g.globalAlpha = a * smooth(v.ppd, 9, 14);
				for (const b of bins) {
					const out = o.band === "usual" && outside(s, b.start, b.mean) !== 0;
					g.beginPath();
					g.arc(mid(b), y(b.mean), out ? r + 0.6 : r, 0, Math.PI * 2);
					g.fillStyle = out ? c.paper : o.color;
					g.fill();
					if (out) {
						g.lineWidth = 1.75;
						g.stroke();
					}
				}
			}
		}
	g.globalAlpha = 1;

	if (v.len > 1.02) {
		const range = s.over(v.from, v.to);
		if (range) average(g, v, y(range.mean), o.color);
	}
	if (o.bead !== false)
		for (const one of all) bead(g, v, one, y, o.color, o.bridge ?? 3);
	return y;
}

/** The mean of the picked stretch, across it. */
function average(g: Ctx, v: View, y: number, color: string) {
	g.save();
	g.strokeStyle = color;
	g.lineWidth = 1.5;
	g.setLineDash([2, 4]);
	g.lineCap = "round";
	g.beginPath();
	g.moveTo(v.x(v.from), y);
	g.lineTo(v.x(v.to + 1), y);
	g.stroke();
	g.restore();
}

/** Where the line meets the stem, and the mouse's line. */
export function bead(
	g: Ctx,
	v: View,
	s: Series,
	y: Y,
	color: string,
	within = 0,
) {
	const level = levelOf(v.ppd);
	const put = (x: number, value: number, big: boolean) => {
		g.beginPath();
		g.arc(x, y(value), big ? 5 : 4, 0, Math.PI * 2);
		g.fillStyle = color;
		g.fill();
		g.lineWidth = 2;
		g.strokeStyle = ink().paper;
		g.stroke();
	};
	if (level !== "day") {
		// Between weeks the bead rides the line it can see.
		const at = v.hover === null ? v.at : v.hover + 0.5;
		const bins = visible(s.bins(level), v);
		const i = bins.findIndex((b) => (b.start + b.end) / 2 > at);
		const b = bins[i] ?? bins.at(-1);
		const a = i > 0 ? bins[i - 1] : b;
		if (!a || !b || at > b.end) return;
		const [ma, mb] = [(a.start + a.end) / 2, (b.start + b.end) / 2];
		const t = mb > ma ? Math.min(1, Math.max(0, (at - ma) / (mb - ma))) : 0;
		put(v.x(at), a.mean + (b.mean - a.mean) * t, v.hover === null);
		return;
	}
	if (v.hover !== null) {
		const value = s.at(v.hover);
		if (value !== undefined) put(v.x(v.hover + 0.5), value, false);
	}
	const base = Math.floor(v.at - 0.5);
	const a = s.latest(base, within);
	const b = s.at(base + 1);
	if (!a && b === undefined) return;
	const t = v.at - 0.5 - base;
	const from = a?.value ?? b ?? 0;
	// At rest the bead is a reading, never something in between.
	if (t < 0.02 && s.at(base) === undefined) return;
	put(v.N, from + ((b ?? from) - from) * t, true);
}

export type BarOptions = {
	parts: { s: Series; color: string }[];
	fit: Fit;
	top: number;
	bottom: number;
	/** A week's bar is its days' total, or what a day of it was like. */
	sum: boolean;
	least: number;
	dim?: number;
	ticks?: number;
	alpha?: number;
};

/** A bar lane from a true zero: days merge into weeks, weeks into months. */
export function bars(g: Ctx, v: View, o: BarOptions): Y {
	const c = ink();
	const w = weights(v);
	const main = levelOf(v.ppd);
	const of = (b: Bin) => (o.sum ? b.sum : b.mean);
	const stacks = (level: Level) => {
		const map = new Map<
			number,
			{ start: number; end: number; vs: number[]; total: number }
		>();
		o.parts.forEach((p, i) => {
			for (const b of visible(p.s.bins(level), v)) {
				const row = map.get(b.start) ?? {
					start: b.start,
					end: b.end,
					vs: [],
					total: 0,
				};
				row.vs[i] = of(b);
				row.total += of(b);
				map.set(b.start, row);
			}
		});
		return map;
	};
	const mainStacks = stacks(main);
	let max = 0;
	for (const r of mainStacks.values()) max = Math.max(max, r.total);
	const b = bounds(0, Math.max(max, o.least), 0, o.ticks ?? 3);
	o.fit.to(0, b.hi, b.ticks);
	const y = scale(o.fit, o.top, o.bottom);

	g.fillStyle = c.line;
	g.fillRect(0, o.bottom, v.W, 1);

	const focus = v.hover ?? v.to;
	for (const level of LEVELS) {
		const a = w[level];
		if (a < 0.02) continue;
		const rows = level === main ? mainStacks : stacks(level);
		for (const r of rows.values()) {
			const x0 = v.x(r.start);
			const x1 = v.x(r.end);
			const gap = Math.min(10, Math.max(0.6, (x1 - x0) * 0.16));
			const inside =
				v.hover === null && v.len > 1.02
					? r.end > v.from && r.start <= v.to
					: focus >= r.start && focus < r.end;
			g.globalAlpha = a * (o.alpha ?? 1) * (inside ? 1 : (o.dim ?? 0.72));
			let base = 0;
			const last = r.vs.reduce((at, n, i) => ((n ?? 0) > 0 ? i : at), -1);
			r.vs.forEach((n, i) => {
				if (!n) return;
				const top = y(base + n);
				const bottom = y(base);
				const crack = base > 0 && bottom - top > 2 ? 1 : 0;
				box(
					g,
					x0 + gap / 2,
					top,
					x1 - x0 - gap,
					bottom - top - crack,
					i === last ? [3, 3, 0, 0] : 0,
				);
				g.fillStyle = o.parts[i]?.color ?? c.ink;
				g.fill();
				base += n;
			});
		}
	}
	g.globalAlpha = 1;
	return y;
}

/** The scale's own numbers, small, at the strip's far edge. */
export function axis(
	g: Ctx,
	v: View,
	fit: Fit,
	y: Y,
	fmt: (n: number) => string,
	o: { rules?: boolean; skipZero?: boolean } = {},
) {
	const c = ink();
	for (const t of fit.ticks) {
		if (o.skipZero && t === 0) continue;
		const at = y(t);
		if (o.rules) {
			g.fillStyle = c.line;
			g.fillRect(0, Math.round(at), v.W, 1);
		}
	}
	for (const t of fit.ticks) {
		if (o.skipZero && t === 0) continue;
		write(g, fmt(t), v.W - 6, y(t), { align: "right", color: c.faint });
	}
}
