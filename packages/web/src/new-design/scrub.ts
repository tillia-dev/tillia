/** Hands on the strip: drag, flick, pinch, wheel, tap a day, look at a day. */
import { type RefObject, useEffect } from "react";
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

const TAP = 5;

export function useScrub(
	ref: RefObject<HTMLElement | null>,
	o: { wheelZooms?: boolean; onTap?: (day: number, y: number) => boolean } = {},
) {
	const { wheelZooms = false, onTap } = o;
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		const fingers = new Map<number, { x: number; y: number }>();
		let start: { x: number; y: number } | null = null;
		let moving = false;
		let pinch: { gap: number; span: number } | null = null;
		let last = 0;
		let speed = speedometer();
		let lastTap = 0;
		const local = (e: PointerEvent | MouseEvent) =>
			e.clientX - el.getBoundingClientRect().left;
		const gap = () => {
			const [a, b] = [...fingers.values()];
			return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
		};

		const down = (e: PointerEvent) => {
			if (e.button !== 0) return;
			fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
			if (fingers.size === 2) {
				pinch = { gap: gap(), span: thread.span };
				moving = true;
				thread.hold();
				return;
			}
			start = { x: e.clientX, y: e.clientY };
			last = e.clientX;
			moving = false;
			speed = speedometer();
			speed.add(e.clientX);
			// Catches a strip that is still coasting.
			thread.hold();
		};
		const move = (e: PointerEvent) => {
			if (!fingers.has(e.pointerId)) {
				if (e.pointerType === "mouse") thread.hoverAt(local(e));
				return;
			}
			fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
			if (pinch) {
				if (gap() > 10) thread.zoom(pinch.span * (pinch.gap / gap()), 30);
				return;
			}
			if (!start) return;
			if (!moving && Math.abs(e.clientX - start.x) > TAP) {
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
			if (!fingers.delete(e.pointerId)) return;
			delete el.dataset.held;
			if (pinch) {
				if (fingers.size === 0) {
					pinch = null;
					thread.release(0);
				}
				start = null;
				return;
			}
			if (moving) thread.release(-speed.read() / (thread.W / thread.span));
			else if (start && e.type === "pointerup") {
				const now = performance.now();
				const day = thread.dayAt(local(e));
				if (e.pointerType !== "mouse" && now - lastTap < 300) {
					thread.go(day);
					thread.zoomBy(0.4, 160);
				} else if (!onTap?.(day, e.clientY - el.getBoundingClientRect().top))
					thread.go(day);
				lastTap = now;
			} else thread.release(0);
			start = null;
			moving = false;
		};
		const leave = () => thread.setHover(null);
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
		el.addEventListener("wheel", wheel, { passive: false });
		return () => {
			el.removeEventListener("pointerdown", down);
			el.removeEventListener("pointermove", move);
			el.removeEventListener("pointerup", up);
			el.removeEventListener("pointercancel", up);
			el.removeEventListener("pointerleave", leave);
			el.removeEventListener("wheel", wheel);
		};
	}, [ref, wheelZooms, onTap]);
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
