/**
 * One camera for the whole app: which day stands under the stem, how many
 * days are in view, and how long the picked stretch is. Pages never own
 * time; they draw whatever this says, every frame, outside React. React only
 * hears about whole days (`useThread`), or once things come to rest
 * (`useSettled`).
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { todayNumber } from "./time";

/** What a frame is drawn from. */
export type View = {
	/** The moment under the stem, a day number with its fraction. */
	at: number;
	/** Days across the strip, and pixels per day. */
	span: number;
	ppd: number;
	/** The strip's width and the stem's x. */
	W: number;
	N: number;
	x: (day: number) => number;
	/** The picked stretch, both days included; the same day when none is. */
	from: number;
	to: number;
	/** `to - from + 1`, eased while it changes. */
	len: number;
	/** The day the mouse is over. */
	hover: number | null;
	/** 0 to 1 as a page draws itself in. */
	reveal: number;
	today: number;
	first: number;
};

export type Snap = {
	day: number;
	len: number;
	from: number;
	hover: number | null;
	/** Something is moving: skip what's expensive. */
	busy: boolean;
	today: number;
	first: number;
	/** The strip is close enough to read hours, and roughly which days it shows. */
	hours: boolean;
	left: number;
	right: number;
};

export const MIN_SPAN = 1.5;

/**
 * Pixels per day over which one resolution fades into the next. The thread
 * travels through these but never rests in one: half a fade reads as a blur.
 */
export const FADES = {
	months: [0.74, 0.94],
	weeks: [3.6, 5],
	days: [15.5, 17.5],
	hours: [88, 122],
} as const;
export type Fade = keyof typeof FADES;
export const past = (v: View, fade: Fade) =>
	smooth(v.ppd, FADES[fade][0], FADES[fade][1]);
const clamp = (v: number, lo: number, hi: number) =>
	Math.min(hi, Math.max(lo, v));

export const calm = () =>
	window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export class Thread {
	today = todayNumber();
	/** A year back until `setFirst` says otherwise. */
	first = this.today - 365;
	at = this.today + 0.5;
	span = 28;
	len = 1;
	/** Where the stem is while it is being carried, in px from its place. */
	shift = 0;
	hover: number | null = null;
	private hoverX: number | null = null;
	W = 0;
	/** The stem's place across the strip. */
	place = 0.78;
	reveal = 1;
	private entered = 0;

	private toAt = this.at;
	private toSpan = this.span;
	/** The zoom asked for, before it's moved out of a fade. */
	private wish = this.span;
	private toLen = 1;
	private tau = 325;
	private spanTau = 120;
	private held = false;
	/** The stem is off its place, under a finger. */
	carried = false;
	private raf = 0;
	private last = 0;
	private frames = new Set<(v: View) => void>();
	private listeners = new Set<() => void>();
	private restTimer = 0;
	private again = false;
	snap: Snap = this.take(false);

	/* Reading */

	view(): View {
		const ppd = this.W / this.span;
		const N = Math.round(this.W * this.place) + this.shift;
		const to = clamp(Math.floor(this.at), this.first, this.today);
		return {
			at: this.at,
			span: this.span,
			ppd,
			W: this.W,
			N,
			x: (d) => N + (d - this.at) * ppd,
			to,
			from: Math.max(this.first, to - Math.round(this.toLen) + 1),
			len: this.len,
			hover: this.hover,
			reveal: this.reveal,
			today: this.today,
			first: this.first,
		};
	}
	dayAt(x: number) {
		const v = this.view();
		return clamp(Math.floor(v.at + (x - v.N) / v.ppd), this.first, this.today);
	}
	get maxSpan() {
		return Math.max(60, (this.today - this.first + 1) / this.place) * 1.02;
	}
	get targetSpan() {
		return this.toSpan;
	}
	/** The day it stands on, or is on its way to. */
	get targetDay() {
		return Math.floor(this.toAt);
	}
	get targetLen() {
		return this.toLen;
	}

	private take(busy: boolean): Snap {
		const day = clamp(Math.floor(this.at), this.first, this.today);
		const len = Math.round(this.toLen);
		const ppd = this.W / this.span || 1;
		const left = Math.floor(this.at - (this.W * this.place) / ppd);
		return {
			day,
			len,
			from: Math.max(this.first, day - len + 1),
			hover: this.hover,
			busy,
			today: this.today,
			first: this.first,
			hours: ppd > 80,
			left,
			right: Math.ceil(this.at + (this.W * (1 - this.place)) / ppd),
		};
	}

	/* Subscribing */

	onFrame(draw: (v: View) => void) {
		this.frames.add(draw);
		this.wake();
		return () => {
			this.frames.delete(draw);
		};
	}
	subscribe = (listener: () => void) => {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	};
	private tell(busy: boolean) {
		const next = this.take(busy);
		const s = this.snap;
		// The edges of the view change every frame: they count only at rest.
		if (
			next.day === s.day &&
			next.len === s.len &&
			next.hover === s.hover &&
			next.busy === s.busy &&
			next.first === s.first &&
			next.today === s.today &&
			next.hours === s.hours &&
			(busy || (next.left === s.left && next.right === s.right))
		)
			return;
		this.snap = next;
		for (const l of this.listeners) l();
	}

	/* The loop runs only while something moves. */

	wake() {
		if (this.raf) return;
		this.last = 0;
		this.raf = requestAnimationFrame(this.tick);
	}
	private tick = (now: number) => {
		const dt = this.last ? Math.min(48, now - this.last) : 16;
		this.last = now;
		const still = calm();
		const ease = (tau: number) => (still ? 1 : 1 - Math.exp(-dt / tau));
		let moving = false;

		if (!this.held) {
			const gap = this.toAt - this.at;
			// Slowing for ever reads as lag: the last few pixels keep a pace.
			const pace = (dt * 0.012 * this.span) / (this.W || 1);
			if (Math.abs(gap) <= pace + 0.25 / (this.W / this.span || 1))
				this.at = this.toAt;
			else {
				this.at +=
					Math.sign(gap) *
					Math.min(Math.abs(gap), Math.abs(gap) * ease(this.tau) + pace);
				moving = true;
			}
		}
		const zoom = Math.log(this.toSpan / this.span);
		if (Math.abs(zoom) < 0.0008 + dt * 0.0005) this.span = this.toSpan;
		else {
			const by = Math.abs(zoom) * ease(this.spanTau) + dt * 0.0005;
			this.span *= Math.exp(Math.sign(zoom) * Math.min(Math.abs(zoom), by));
			moving = true;
		}
		const grow = this.toLen - this.len;
		if (Math.abs(grow) < 0.01) this.len = this.toLen;
		else {
			this.len += grow * ease(70);
			moving = true;
		}
		if (!this.carried) {
			if (Math.abs(this.shift) < 0.3) this.shift = 0;
			else {
				this.shift *= 1 - ease(110);
				moving = true;
			}
		}
		if (this.reveal < 1) {
			// By the clock, not by frames: a slow first paint must not hold it.
			this.entered ||= now;
			this.reveal = still ? 1 : Math.min(1, (now - this.entered) / 750);
			moving = true;
		}

		if (this.hoverX !== null) this.hover = this.dayAt(this.hoverX);
		const v = this.view();
		this.again = false;
		for (const draw of this.frames) draw(v);
		moving ||= this.again;
		const busy = moving || this.held;
		if (busy) {
			window.clearTimeout(this.restTimer);
			this.restTimer = window.setTimeout(() => this.tell(false), 130);
			this.tell(true);
		} else this.tell(this.snap.busy);
		this.raf = moving ? requestAnimationFrame(this.tick) : 0;
	};
	/** From inside a draw: something of its own is still easing. */
	keep() {
		this.again = true;
	}
	/** Data arrived, the theme changed: draw once more. */
	redraw() {
		this.wake();
	}

	/* Moving through time */

	/** Lands on a day's noon: the stem always stands in the middle of a day. */
	private noon(at: number) {
		return clamp(Math.floor(at), this.first, this.today) + 0.5;
	}
	hold() {
		this.held = true;
		this.toAt = this.at;
	}
	/** The strip follows the finger, with a little give past either end. */
	drag(days: number) {
		const lo = this.first + 0.5;
		const hi = this.today + 0.5;
		const over = this.at > hi || this.at < lo;
		this.at = clamp(
			this.at + days * (over ? 0.3 : 1),
			lo - this.span * 0.12,
			hi + this.span * 0.12,
		);
		this.wake();
	}
	/** Lets go at a speed (days per ms): coasts, and comes to rest on a day. */
	release(speed: number) {
		this.held = false;
		this.tau = 325;
		this.toAt = this.noon(this.at + (Math.abs(speed) > 0 ? speed : 0) * 325);
		if (Math.abs(this.toAt - this.at) < 1) this.tau = 90;
		this.wake();
	}
	go(day: number, tau = 130) {
		this.held = false;
		this.tau = tau;
		this.toAt = this.noon(day + 0.5);
		this.wake();
	}
	step(days: number) {
		this.go(Math.floor(this.toAt) + days, 90);
	}
	/** Wheel and trackpad: moves freely, then settles. */
	private wheelTimer = 0;
	nudge(days: number) {
		this.hold();
		this.drag(days);
		window.clearTimeout(this.wheelTimer);
		this.wheelTimer = window.setTimeout(() => this.release(0), 110);
	}

	/* Zooming, around the stem unless two fingers say where */

	zoom(span: number, tau = 120) {
		this.spanTau = tau;
		this.wish = clamp(span, MIN_SPAN, this.maxSpan);
		this.toSpan = this.wish;
		const ppd = this.W / this.wish;
		for (const [lo, hi] of Object.values(FADES))
			if (ppd > lo && ppd < hi)
				this.toSpan = this.W / (ppd > Math.sqrt(lo * hi) ? hi : lo);
		this.wake();
	}
	zoomBy(factor: number, tau = 90) {
		this.zoom(this.wish * factor, tau);
	}

	/** Two fingers: `day` stays under `x`, as far as the ends allow. */
	pinch(span: number, x: number, day: number) {
		this.held = true;
		this.span = this.toSpan = this.wish = clamp(span, MIN_SPAN, this.maxSpan);
		this.at = this.toAt = clamp(
			day - ((x - Math.round(this.W * this.place)) * this.span) / this.W,
			this.first + 0.5,
			this.today + 0.5,
		);
		this.wake();
	}

	/* The stretch */

	setLen(len: number) {
		const day = clamp(Math.floor(this.toAt), this.first, this.today);
		this.toLen = clamp(Math.round(len), 1, day - this.first + 1);
		this.wake();
	}
	/** Picks from..to and brings it all into view. */
	pick(from: number, to: number) {
		this.go(to, 160);
		this.setLen(to - from + 1);
		const need = (to - from + 1) / (this.place * 0.86);
		if (need > this.toSpan || need < this.toSpan * 0.2)
			this.zoom(Math.max(need, 7), 170);
		this.wake();
	}
	/** Carries the stem itself: the stretch's start stays where it is. */
	carry(px: number, start: number | null) {
		this.carried = true;
		this.held = true;
		const v = this.view();
		const base = Math.round(this.W * this.place);
		const x = clamp(px, 24, this.W - 8);
		const day = clamp(
			v.at + (x - v.N) / v.ppd,
			start ?? this.first,
			this.today + 0.5,
		);
		// The strip stays put, the stem moves over it.
		this.shift = v.N + (day - v.at) * v.ppd - base;
		this.at = day;
		if (start !== null)
			this.toLen = this.len = Math.max(1, Math.floor(day) - start + 1);
		this.wake();
	}
	drop() {
		this.carried = false;
		this.held = false;
		const was = this.at;
		this.at = this.toAt = this.noon(this.at);
		this.shift += (this.at - was) * (this.W / this.span);
		// Back in its place, the stem leaves less room for a long stretch.
		const need = this.toLen / (this.place * 0.86);
		if (this.toLen > 1 && need > this.toSpan) this.zoom(need, 170);
		this.wake();
	}

	/* Set-up */

	size(W: number, place: number) {
		if (W === this.W && place === this.place) return;
		this.W = W;
		this.place = place;
		this.zoom(this.wish);
	}
	setFirst(first: number) {
		const next = Math.min(first, this.today);
		if (next === this.first) return;
		this.first = next;
		if (this.toAt < next) this.toAt = this.noon(next);
		this.wake();
	}
	/** Past midnight in an app left open: a stem on today moves on with it. */
	rollOver() {
		const today = todayNumber();
		if (today === this.today) return;
		const stood = this.targetDay === this.today;
		this.today = today;
		if (stood && !this.held) this.go(today);
		else this.wake();
	}
	/** The mouse rests while the strip moves on under it. */
	hoverAt(x: number) {
		this.hoverX = x;
		this.setHover(this.dayAt(x));
	}
	setHover(day: number | null) {
		if (day === null) this.hoverX = null;
		if (this.hover === day) return;
		this.hover = day;
		this.wake();
	}
	enter() {
		this.reveal = calm() ? 1 : 0;
		this.entered = 0;
		this.wake();
	}
}

export const thread = new Thread();

/** The day, the stretch and what's under the mouse, as they change. */
export const useThread = () =>
	useSyncExternalStore(thread.subscribe, () => thread.snap);

/** The same, but only once it has come to rest: for fetching and long lists. */
export function useSettled() {
	const [snap, setSnap] = useState(thread.snap);
	useEffect(
		() =>
			thread.subscribe(() => {
				const next = thread.snap;
				if (next.busy) return;
				setSnap((was) =>
					was.day === next.day &&
					was.len === next.len &&
					was.first === next.first &&
					was.today === next.today &&
					was.hours === next.hours &&
					was.left === next.left &&
					was.right === next.right
						? was
						: next,
				);
			}),
		[],
	);
	return snap;
}

/** How far the days have opened into hours. */
export const hourly = (v: View) => past(v, "hours");

/** Eases from 0 to 1 as `v` crosses lo..hi. */
export const smooth = (v: number, lo: number, hi: number) => {
	const t = clamp((v - lo) / (hi - lo), 0, 1);
	return t * t * (3 - 2 * t);
};

/** What the figures say: the day under the mouse, else the stem's stretch. */
export function usePeek() {
	const s = useThread();
	return s.hover === null
		? { day: s.day, from: s.from, len: s.len, peeking: false }
		: { day: s.hover, from: s.hover, len: 1, peeking: true };
}
