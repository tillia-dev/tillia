/**
 * Hands on the strip: drag, flick, pinch, wheel, tap a day, look at a day, or
 * hold and drag for a stretch of days.
 */
import {
	type KeyboardEvent as Key,
	type RefObject,
	useEffect,
	useLayoutEffect,
	useRef,
} from "react";
import { thread } from "./engine";

/** Speed over the last few moves, so a flick counts and a pause doesn't. */
export function speedometer() {
	let trail: { t: number; x: number }[] = [];
	return {
		add(x: number) {
			const t = performance.now();
			trail = [...trail.filter((p) => t - p.t < 90), { t, x }];
		},
		/** px per ms. */
		read() {
			const t = performance.now();
			const recent = trail.filter((p) => t - p.t < 90);
			const a = recent[0];
			const b = recent.at(-1);
			return a && b && b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0;
		},
	};
}

/** How far a finger may stray in a tap, and how long it rests for a hold. */
const TAP = 5;
const HOLD = 380;

/* Two fingers rarely land on the same lane, so a pinch belongs to them all. */
const fingers = new Map<number, { x: number; y: number }>();
let pinch: { gap: number; span: number; day: number } | null = null;
const spread = () => {
	const [a, b] = [...fingers.values()];
	return a && b
		? { gap: Math.hypot(a.x - b.x, a.y - b.y), middle: (a.x + b.x) / 2 }
		: null;
};

/** Pinching anywhere on `ref`: the day between the fingers stays there. */
export function usePinch(ref: RefObject<HTMLElement | null>) {
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		const left = () => el.getBoundingClientRect().left;
		const down = (e: PointerEvent) => {
			if (e.pointerType === "mouse" || thread.carried) return;
			fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
			const now = spread();
			if (fingers.size !== 2 || !now) return;
			const v = thread.view();
			pinch = {
				gap: Math.max(now.gap, 10),
				span: v.span,
				day: v.at + (now.middle - left() - v.N) / v.ppd,
			};
			thread.hold();
		};
		const move = (e: PointerEvent) => {
			if (!fingers.has(e.pointerId)) return;
			fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
			const now = spread();
			if (pinch && now && now.gap > 10)
				thread.pinch(
					pinch.span * (pinch.gap / now.gap),
					now.middle - left(),
					pinch.day,
				);
		};
		// On the window: a lane can go while a finger is on it.
		const up = (e: PointerEvent) => {
			if (!fingers.delete(e.pointerId) || !pinch || fingers.size > 0) return;
			pinch = null;
			thread.zoomBy(1);
			thread.release(0);
		};
		// Or the page scrolls away with the two fingers.
		const stay = (e: TouchEvent) => {
			if (pinch && e.cancelable) e.preventDefault();
		};
		el.addEventListener("pointerdown", down);
		el.addEventListener("pointermove", move);
		el.addEventListener("touchmove", stay, { passive: false });
		window.addEventListener("pointerup", up);
		window.addEventListener("pointercancel", up);
		return () => {
			el.removeEventListener("pointerdown", down);
			el.removeEventListener("pointermove", move);
			el.removeEventListener("touchmove", stay);
			window.removeEventListener("pointerup", up);
			window.removeEventListener("pointercancel", up);
		};
	}, [ref]);
}

export function useScrub(
	ref: RefObject<HTMLElement | null>,
	o: { wheelZooms?: boolean; onTap?: (day: number, y: number) => boolean } = {},
) {
	const { wheelZooms = false } = o;
	// A page renders as its day changes: that must not end the drag doing it.
	const onTap = useRef(o.onTap);
	useLayoutEffect(() => {
		onTap.current = o.onTap;
	});
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		let finger: number | null = null;
		let start: { x: number; y: number } | null = null;
		let moving = false;
		let last = 0;
		let speed = speedometer();
		let lastTap = 0;
		/** The day a hold began on, while its stretch is being drawn. */
		let picking: number | null = null;
		let holdTimer = 0;
		const local = (e: PointerEvent | MouseEvent) =>
			e.clientX - el.getBoundingClientRect().left;

		const down = (e: PointerEvent) => {
			if (e.button !== 0 || finger !== null) return;
			finger = e.pointerId;
			start = { x: e.clientX, y: e.clientY };
			last = e.clientX;
			moving = false;
			speed = speedometer();
			speed.add(e.clientX);
			// Catches a strip that is still coasting.
			thread.hold();
			if (e.pointerType === "mouse") return;
			const x = local(e);
			holdTimer = window.setTimeout(() => {
				if (!start || moving || pinch) return;
				picking = thread.dayAt(x);
				el.dataset.held = "";
				navigator.vibrate?.(8);
				stretchTo(picking);
			}, HOLD);
		};
		/** The strip stays put; the stem stands at the stretch's later end. */
		const stretchTo = (day: number) => {
			if (picking === null) return;
			const to = Math.max(day, picking);
			thread.carry(thread.view().x(to + 0.5), Math.min(day, picking));
		};
		const move = (e: PointerEvent) => {
			if (e.pointerId !== finger) {
				if (e.pointerType === "mouse") thread.hoverAt(local(e));
				return;
			}
			if (picking !== null) {
				stretchTo(thread.dayAt(local(e)));
				return;
			}
			if (pinch || !start) return;
			if (!moving && Math.abs(e.clientX - start.x) > TAP) {
				window.clearTimeout(holdTimer);
				moving = true;
				last = e.clientX;
				el.setPointerCapture(e.pointerId);
				el.dataset.held = "";
				thread.setHover(null);
			}
			if (!moving) return;
			speed.add(e.clientX);
			thread.drag(-(e.clientX - last) / (thread.W / thread.span));
			last = e.clientX;
		};
		const up = (e: PointerEvent) => {
			if (e.pointerId !== finger) return;
			finger = null;
			window.clearTimeout(holdTimer);
			delete el.dataset.held;
			if (picking !== null) {
				picking = null;
				thread.drop();
			} else if (pinch) {
				// Its last finger lets go of the strip.
			} else if (moving)
				thread.release(-speed.read() / (thread.W / thread.span));
			else if (start && e.type === "pointerup") {
				const now = performance.now();
				const day = thread.dayAt(local(e));
				if (e.pointerType !== "mouse" && now - lastTap < 300) {
					thread.go(day);
					thread.zoomBy(0.4, 160);
				} else if (
					!onTap.current?.(day, e.clientY - el.getBoundingClientRect().top)
				)
					thread.go(day);
				lastTap = now;
			} else thread.release(0);
			start = null;
			moving = false;
		};
		const leave = () => thread.setHover(null);
		// The finger is drawing a stretch, not scrolling the page.
		const stay = (e: TouchEvent) => {
			if (picking !== null && e.cancelable) e.preventDefault();
		};
		const wheel = (e: WheelEvent) => {
			const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
			if (e.ctrlKey || e.metaKey || (wheelZooms && !sideways)) {
				e.preventDefault();
				thread.zoomBy(Math.exp(e.deltaY * (e.ctrlKey ? 0.012 : 0.0025)), 60);
			} else if (sideways || e.shiftKey) {
				e.preventDefault();
				thread.nudge(
					(sideways ? e.deltaX : e.deltaY) / (thread.W / thread.span),
				);
			}
		};
		el.addEventListener("pointerdown", down);
		el.addEventListener("pointermove", move);
		el.addEventListener("pointerup", up);
		el.addEventListener("pointercancel", up);
		el.addEventListener("pointerleave", leave);
		el.addEventListener("touchmove", stay, { passive: false });
		el.addEventListener("wheel", wheel, { passive: false });
		return () => {
			window.clearTimeout(holdTimer);
			// Gone under a finger: nothing else would let go of the strip.
			if (picking !== null) thread.drop();
			else if (finger !== null && !pinch) thread.release(0);
			el.removeEventListener("pointerdown", down);
			el.removeEventListener("pointermove", move);
			el.removeEventListener("pointerup", up);
			el.removeEventListener("pointercancel", up);
			el.removeEventListener("pointerleave", leave);
			el.removeEventListener("touchmove", stay);
			el.removeEventListener("wheel", wheel);
		};
	}, [ref, wheelZooms]);
}

/** The keys of a slider whose value is the day. */
export function dayKeys(e: Key) {
	const steps: Record<string, number> = {
		ArrowLeft: e.shiftKey ? -7 : -1,
		ArrowDown: -1,
		ArrowRight: e.shiftKey ? 7 : 1,
		ArrowUp: 1,
		PageDown: -30,
		PageUp: 30,
	};
	const by = steps[e.key];
	if (by !== undefined) thread.step(by);
	else if (e.key === "Home") thread.go(thread.first, 200);
	else if (e.key === "End") thread.go(thread.today, 200);
	else return;
	e.preventDefault();
}

const TYPING =
	"input, textarea, select, [contenteditable], [role=slider], [role=menu], [role=dialog], [role=listbox], [role=radiogroup], [data-slot=drawer-content]";

/** The arrows move time from anywhere on the page. */
export function useScrubKeys() {
	useEffect(() => {
		const key = (e: KeyboardEvent) => {
			if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
			if (e.target instanceof Element && e.target.closest(TYPING)) return;
			if (document.querySelector("[role=dialog]")) return;
			switch (e.key) {
				case "ArrowLeft":
					thread.step(e.shiftKey ? -7 : -1);
					break;
				case "ArrowRight":
					thread.step(e.shiftKey ? 7 : 1);
					break;
				case "+":
				case "=":
					thread.zoomBy(0.7, 120);
					break;
				case "-":
					thread.zoomBy(1 / 0.7, 120);
					break;
				case "t":
					thread.go(thread.today, 200);
					break;
				case "Escape":
					thread.setLen(1);
					return;
				default:
					return;
			}
			e.preventDefault();
		};
		window.addEventListener("keydown", key);
		return () => window.removeEventListener("keydown", key);
	}, []);
}
