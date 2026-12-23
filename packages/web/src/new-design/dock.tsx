/**
 * The ground: the day ruler that never leaves the screen. Grass grows along
 * it, a blade as tall as that day's training, with a flower where a blood
 * test was taken. The stem's own flower rolls on it a petal at a time.
 */
import { ArrowRight, X, ZoomIn } from "lucide-react";
import {
	type KeyboardEvent,
	type PointerEvent as ReactPointerEvent,
	useEffect,
	useRef,
	useState,
} from "react";
import { type Ctx, flower, ink, write } from "./draw";
import {
	hourly,
	MIN_SPAN,
	past,
	smooth,
	thread,
	useSettled,
	useThread,
	type View,
} from "./engine";
import type { Mark } from "./lanes";
import { useScrub } from "./scrub";
import type { Series } from "./series";
import { useCanvas } from "./strip";
import {
	dateOf,
	full,
	monday,
	monthLong,
	monthShort,
	monthStart,
	spanWords,
	stretch,
	tag,
	weekdayShort,
	yearOf,
} from "./time";

export const GRASS = 20;

/** The same number for the same blade every time. */
const hash = (n: number) => {
	const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
	return s - Math.floor(s);
};

function grass(g: Ctx, v: View, load: Series | null) {
	if (!load || load.count === 0) return;
	const c = ink();
	const lo = Math.floor(v.at - v.N / v.ppd) - 1;
	const hi = Math.min(v.today, v.at + (v.W - v.N) / v.ppd + 1);
	// About one blade every five pixels, whatever the zoom.
	const many = Math.min(26, Math.floor(v.ppd / 5));
	const step = many >= 1 ? 1 : Math.ceil(5 / v.ppd);
	g.fillStyle = c.leaf;
	g.beginPath();
	for (let d = Math.floor(lo / step) * step; d <= hi; d += step) {
		const value =
			step === 1 ? (load.at(d) ?? 0) : (load.over(d, d + step - 1)?.mean ?? 0);
		if (value <= 0) continue;
		const blades = Math.max(1, many);
		for (let i = 0; i < blades; i++) {
			const r = hash(d * 31 + i);
			const tall =
				Math.min(1, value / 170) *
				(GRASS - 3) *
				(0.72 + 0.28 * r) *
				Math.min(1, v.reveal * 1.6);
			const x = v.x(d + ((i + 0.5) / blades) * step);
			const lean = (hash(d * 17 + i) - 0.5) * 5;
			g.moveTo(x - 1.4, GRASS);
			g.quadraticCurveTo(x - 0.6, GRASS - tall * 0.5, x + lean, GRASS - tall);
			g.quadraticCurveTo(x + 1, GRASS - tall * 0.4, x + 1.4, GRASS);
		}
	}
	g.fill();
}

function ruler(
	g: Ctx,
	v: View,
	H: number,
	load: Series | null,
	marks: Mark[],
	inset: number,
) {
	const c = ink();
	const top = GRASS;
	const low = H - 15;
	const high = top + 18;
	const lo = v.at - v.N / v.ppd;
	const hi = v.at + (v.W - v.N) / v.ppd;

	// The stem comes through the paper the grass stands against.
	g.fillStyle = c.ink;
	g.fillRect(v.N - 0.75, 0, 1.5, top);
	grass(g, v, load);
	for (const m of marks) {
		if (m.kind !== "lab") continue;
		const x = v.x(m.day + 0.5);
		if (x < -20 || x > v.W + 20) continue;
		g.strokeStyle = c.leaf;
		g.lineWidth = 1.5;
		g.beginPath();
		g.moveTo(x, top);
		g.lineTo(x, top - 8);
		g.stroke();
		flower(g, x, top - 11, 7.5, c.petal, 0, c.ink);
	}

	g.fillStyle = c.ground;
	g.fillRect(0, top, v.W, H - top);
	// Days still to come are turned earth.
	const now = v.x(v.today + 1);
	if (now < v.W) {
		g.globalAlpha = 0.5;
		g.fillStyle = c.onground;
		for (let x = now + 6; x < v.W; x += 7)
			for (let y = top + 7; y < H - 24; y += 7) g.fillRect(x, y, 1, 1);
		g.globalAlpha = 1;
	}

	const tick = (d: number, tall: number, a: number) => {
		g.globalAlpha = a;
		g.fillStyle = c.onground;
		g.fillRect(Math.round(v.x(d)), H - 26 - tall, 1, tall);
	};
	const text = (
		s: string,
		x: number,
		y: number,
		a: number,
		o: {
			bold?: boolean;
			align?: CanvasTextAlign;
			size?: number;
			dim?: boolean;
		} = {},
	) => {
		if (a < 0.03) return;
		g.globalAlpha = a * (o.dim ? 0.55 : 1);
		write(g, s, x, y, {
			color: c.onground,
			weight: o.bold ? 600 : 400,
			align: o.align ?? "center",
			size: o.size ?? 12,
			halo: null,
		});
	};

	const hours = hourly(v);
	const days = past(v, "days") * (1 - hours);
	const weeks = past(v, "weeks") * (1 - past(v, "days"));
	const months = past(v, "months") * (1 - past(v, "weeks"));
	const years = 1 - past(v, "months");
	const loDay = Math.floor(lo) - 1;

	if (hours > 0.02)
		for (let d = loDay; d <= hi; d++)
			for (let h = 0; h < 24; h += v.ppd > 300 ? 3 : 6) {
				tick(d + h / 24, h === 0 ? 14 : 6, hours * (h === 0 ? 0.9 : 0.45));
				text(`${h}:00`, v.x(d + h / 24), low, hours, {
					size: 11,
					dim: h !== 0,
				});
			}
	if (days > 0.02) {
		const named = smooth(v.ppd, 36, 46);
		for (let d = loDay; d <= hi; d++) {
			tick(d, monday(d) === d ? 12 : 5, days * 0.6);
			const on = d === v.to;
			const x = v.x(d + 0.5);
			const s = String(dateOf(d));
			const a = days * (on ? 1 : 0.85);
			if (named > 0.5)
				text(`${weekdayShort(d)} ${s}`, x, low, a, {
					bold: on,
					dim: d > v.today,
				});
			else
				text(s, x, low, a, {
					bold: on,
					size: on ? 14 : 12,
					dim: d > v.today,
				});
		}
	}
	if (weeks > 0.02)
		for (let d = monday(lo); d <= hi; d += 7) {
			tick(d, 8, weeks * 0.6);
			const near = Math.abs(v.x(d + 0.5) - v.N) < 26;
			if (!near)
				text(String(dateOf(d)), v.x(d + 0.5), low, weeks, {
					dim: d > v.today,
				});
		}
	if (weeks + months > 0.02)
		text(String(dateOf(v.to)), v.N, low, weeks, { bold: true, size: 14 });
	for (let d = monthStart(lo); d <= hi; d = monthStart(d, 1)) {
		const january = new Date(d * 864e5).getUTCMonth() === 0;
		tick(
			d,
			january ? 14 : 9,
			Math.max(months, weeks, days * 0.7) * 0.8 + years * (january ? 0.9 : 0.3),
		);
		if (years > 0.02 && v.ppd * 30 > 13)
			text(
				monthShort(d).charAt(0),
				(v.x(d) + v.x(monthStart(d, 1))) / 2,
				low,
				years,
				{ dim: d > v.today },
			);
		if (months > 0.02)
			text(monthShort(d), (v.x(d) + v.x(monthStart(d, 1))) / 2, low, months, {
				dim: d > v.today,
			});
	}

	const leaf = leafAt(v);
	// Then a button stands beside the flower.
	const away = v.to !== v.today || v.len > 1.02;
	// The larger unit stays at the left while any of it is in view.
	const sticky = (starts: number[], name: (d: number) => string, a: number) => {
		if (a < 0.03) return;
		const clear = (x: number, w: number) =>
			// Under the leaf or the flower, or cut by an edge, it's only noise.
			x > inset - 8 &&
			x + w < v.W - 4 &&
			(x > v.N + (away ? 140 : 26) || x + w < v.N - 26) &&
			(x > leaf + 22 || x + w < leaf - 22);
		starts.forEach((d, i) => {
			const next = starts[i + 1];
			g.font = '600 13px Figtree, "Figtree fallback", system-ui, sans-serif';
			let s = name(d);
			let w = g.measureText(s).width;
			const at = () => {
				const x = Math.max(v.x(d) + 9, inset);
				return next === undefined ? x : Math.min(x, v.x(next) - w - 12);
			};
			let x = at();
			if (!clear(x, w)) {
				s = s.replace(/(^\w{3})\w+ \d{4}$/, "$1");
				w = g.measureText(s).width;
				x = at();
				if (!clear(x, w)) return;
			}
			text(s, x, high, a, {
				bold: true,
				align: "left",
				size: 13,
				dim: d > v.today,
			});
		});
	};
	const list = (from: number, next: (d: number) => number) => {
		const out: number[] = [];
		for (let d = from; d <= hi; d = next(d)) out.push(d);
		return out;
	};
	const year0 = Math.round(Date.UTC(yearOf(Math.floor(lo)), 0) / 864e5);
	const yearNext = (d: number) =>
		Math.round(Date.UTC(yearOf(d) + 1, 0) / 864e5);
	sticky(
		list(Math.floor(lo), (d) => d + 1),
		(d) => tag(d),
		hours,
	);
	sticky(
		list(monthStart(lo), (d) => monthStart(d, 1)),
		(d) => (v.ppd * 30 > 130 ? `${monthLong(d)} ${yearOf(d)}` : monthShort(d)),
		Math.max(days, weeks),
	);
	sticky(
		list(year0, yearNext),
		(d) => String(yearOf(d)),
		Math.max(months, years),
	);
	g.globalAlpha = 1;
}

/* The stem's flower: rolls a petal a day, and can be picked up. */

function Wheel() {
	const { day, len } = useThread();
	const button = useRef<HTMLButtonElement>(null);
	const petals = useRef<SVGGElement>(null);
	useEffect(() => {
		let turn = 0;
		let was = thread.at;
		return thread.onFrame((v) => {
			if (button.current)
				button.current.style.transform = `translateX(${v.N}px)`;
			// One petal per day, or as fast as a wheel that size could roll.
			const moved = v.at - was;
			was = v.at;
			const most = Math.abs((moved * v.ppd) / 22) * (180 / Math.PI);
			turn += Math.sign(moved) * Math.min(Math.abs(moved) * 45, most);
			if (Math.abs(moved) < 1e-5) turn = Math.round(turn / 45) * 45;
			petals.current?.setAttribute("transform", `rotate(${turn.toFixed(2)})`);
		});
	}, []);

	const press = (e: ReactPointerEvent<HTMLButtonElement>) => {
		if (e.button !== 0) return;
		const el = e.currentTarget;
		const left = el.parentElement?.getBoundingClientRect().left ?? 0;
		const start = thread.snap.len > 1 ? thread.snap.from : null;
		const x0 = e.clientX;
		let picked = false;
		el.setPointerCapture(e.pointerId);
		const move = (m: PointerEvent) => {
			if (!picked && Math.abs(m.clientX - x0) < 4) return;
			picked = true;
			thread.carry(m.clientX - left, start);
		};
		const up = () => {
			el.removeEventListener("pointermove", move);
			el.removeEventListener("pointerup", up);
			el.removeEventListener("pointercancel", up);
			if (picked) thread.drop();
		};
		el.addEventListener("pointermove", move);
		el.addEventListener("pointerup", up);
		el.addEventListener("pointercancel", up);
	};
	const key = (e: KeyboardEvent) => {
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
	};
	return (
		<button
			ref={button}
			type="button"
			role="slider"
			className="b-wheel"
			aria-label={len > 1 ? "End of the stretch" : "Day"}
			aria-valuemin={thread.first}
			aria-valuemax={thread.today}
			aria-valuenow={day}
			aria-valuetext={full(day)}
			onPointerDown={press}
			onKeyDown={key}
		>
			<svg viewBox="-32 -32 64 64" aria-hidden="true">
				<g ref={petals}>
					{Array.from({ length: 8 }, (_, i) => (
						<ellipse
							key={i}
							cy={-17}
							rx={7.5}
							ry={13}
							transform={`rotate(${i * 45})`}
						/>
					))}
				</g>
				<circle r={8.5} className="b-eye" />
			</svg>
		</button>
	);
}

/** At the stretch's first day; beside the flower while there's none. */
const leafAt = (v: View) =>
	Math.max(20, Math.min(v.x(v.to + 1 - v.len), v.N - 36));

/** The leaf: pulled away from the stem, it opens a stretch of days. */
function Leaf() {
	const { day, from, len } = useThread();
	const button = useRef<HTMLButtonElement>(null);
	const drawn = useRef<HTMLDivElement>(null);
	useEffect(
		() =>
			thread.onFrame((v) => {
				const start = v.x(v.to + 1 - v.len);
				if (button.current)
					button.current.style.transform = `translateX(${leafAt(v)}px)`;
				if (drawn.current) {
					const end = Math.min(v.W, v.x(v.to + 1));
					drawn.current.style.transform = `translateX(${Math.max(0, start)}px)`;
					drawn.current.style.width = `${Math.max(0, end - Math.max(0, start))}px`;
				}
			}),
		[],
	);
	const press = (e: ReactPointerEvent<HTMLButtonElement>) => {
		if (e.button !== 0) return;
		const el = e.currentTarget;
		const left = el.parentElement?.getBoundingClientRect().left ?? 0;
		const x0 = e.clientX;
		let x = e.clientX - left;
		let picked = false;
		let raf = 0;
		el.setPointerCapture(e.pointerId);
		const set = () => {
			const v = thread.view();
			thread.setLen(v.to - Math.floor(v.at + (x - v.N) / v.ppd) + 1);
		};
		// Held at the edge, the view widens under the leaf.
		const pull = () => {
			if (x < 34) {
				thread.zoomBy(1.022, 60);
				set();
			}
			raf = requestAnimationFrame(pull);
		};
		const move = (m: PointerEvent) => {
			if (!picked && Math.abs(m.clientX - x0) < 4) return;
			if (!picked) raf = requestAnimationFrame(pull);
			picked = true;
			x = m.clientX - left;
			set();
		};
		const up = () => {
			cancelAnimationFrame(raf);
			el.removeEventListener("pointermove", move);
			el.removeEventListener("pointerup", up);
			el.removeEventListener("pointercancel", up);
			// A tap opens a week, or closes what was open.
			if (!picked) thread.setLen(thread.snap.len > 1 ? 1 : 7);
		};
		el.addEventListener("pointermove", move);
		el.addEventListener("pointerup", up);
		el.addEventListener("pointercancel", up);
	};
	const key = (e: KeyboardEvent) => {
		const steps: Record<string, number> = {
			ArrowLeft: e.shiftKey ? 7 : 1,
			ArrowDown: 1,
			ArrowRight: e.shiftKey ? -7 : -1,
			ArrowUp: -1,
			PageDown: 30,
			PageUp: -30,
		};
		const by = steps[e.key];
		if (by !== undefined) {
			const next = Math.max(1, thread.targetLen + by);
			thread.setLen(next);
			if (next > thread.targetSpan * thread.place * 0.92)
				thread.zoom(next / (thread.place * 0.86));
		} else if (e.key === "Home" || e.key === "Escape") thread.setLen(1);
		else return;
		e.preventDefault();
	};
	return (
		<>
			<div ref={drawn} className="b-picked" data-open={len > 1 || undefined} />
			<button
				ref={button}
				type="button"
				role="slider"
				className="b-leaf"
				data-open={len > 1 || undefined}
				aria-label="Start of the stretch"
				aria-valuemin={thread.first}
				aria-valuemax={day}
				aria-valuenow={from}
				aria-valuetext={
					len > 1 ? `${full(from)}, ${len} days` : "One day, no stretch picked"
				}
				title="Pull to pick a stretch of days"
				onPointerDown={press}
				onKeyDown={key}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M20 4C10 4 3 9 3 20 14 20 20 14 20 4Z" />
					<path className="b-vein" d="M5 18.5 15 8.5" />
				</svg>
			</button>
		</>
	);
}

/** How much time is in view: one continuous scale from days to years. */
export function Zoom() {
	const track = useRef<HTMLDivElement>(null);
	const thumb = useRef<HTMLDivElement>(null);
	const settled = useSettled();
	const words = useRef<HTMLSpanElement>(null);
	useEffect(
		() =>
			thread.onFrame((v) => {
				const max = Math.log(thread.maxSpan / MIN_SPAN);
				const p = Math.log(v.span / MIN_SPAN) / max;
				if (thumb.current) thumb.current.style.left = `${p * 100}%`;
				const s = `${spanWords(v.span)} in view`;
				if (words.current && words.current.textContent !== s)
					words.current.textContent = s;
			}),
		[],
	);
	const max = Math.log(thread.maxSpan / MIN_SPAN);
	const press = (e: ReactPointerEvent<HTMLDivElement>) => {
		if (e.button !== 0) return;
		const el = e.currentTarget;
		el.setPointerCapture(e.pointerId);
		const to = (x: number, tau: number) => {
			const r = track.current?.getBoundingClientRect();
			if (!r) return;
			const p = Math.min(1, Math.max(0, (x - r.left) / r.width));
			thread.zoom(MIN_SPAN * Math.exp(p * max), tau);
		};
		to(e.clientX, 170);
		const move = (m: PointerEvent) => to(m.clientX, 50);
		const up = () => {
			el.removeEventListener("pointermove", move);
			el.removeEventListener("pointerup", up);
			el.removeEventListener("pointercancel", up);
		};
		el.addEventListener("pointermove", move);
		el.addEventListener("pointerup", up);
		el.addEventListener("pointercancel", up);
	};
	const key = (e: KeyboardEvent) => {
		if (e.key === "ArrowRight" || e.key === "ArrowUp") thread.zoomBy(1.25);
		else if (e.key === "ArrowLeft" || e.key === "ArrowDown") thread.zoomBy(0.8);
		else if (e.key === "PageUp") thread.zoomBy(2);
		else if (e.key === "PageDown") thread.zoomBy(0.5);
		else if (e.key === "Home") thread.zoom(MIN_SPAN, 200);
		else if (e.key === "End") thread.zoom(thread.maxSpan, 200);
		else return;
		e.preventDefault();
	};
	const span = thread.span;
	const place = (days: number) => Math.log(days / MIN_SPAN) / max;
	const marks = [
		{ span: 3, label: "Days" },
		{ span: 28, label: "Weeks" },
		{ span: 190, label: "Months" },
		// A short history ends before, or on top of, the longer marks.
	].filter((m) => place(m.span) < 0.8);
	marks.push({ span: thread.maxSpan, label: "All" });
	return (
		<div className="b-zoom">
			<span ref={words} className="b-zoom-words" aria-hidden />
			<div
				className="b-zoom-hit"
				role="slider"
				tabIndex={0}
				aria-label="Time in view"
				aria-valuemin={Math.round(MIN_SPAN)}
				aria-valuemax={Math.round(thread.maxSpan)}
				aria-valuenow={Math.round(span)}
				aria-valuetext={`${spanWords(span)} in view`}
				data-day={settled.day}
				onPointerDown={press}
				onKeyDown={key}
			>
				<div ref={track} className="b-zoom-track">
					{Array.from({ length: 41 }, (_, i) => (
						<i
							key={i}
							style={{
								left: `${(i / 40) * 100}%`,
								height: 3 + (1 - i / 40) * 9,
							}}
						/>
					))}
					<div ref={thumb} className="b-zoom-thumb" />
				</div>
			</div>
			<div className="b-zoom-marks">
				{marks.map((m, i) => (
					<button
						key={m.label}
						type="button"
						tabIndex={-1}
						style={{
							left: i && `${place(m.span) * 100}%`,
						}}
						onClick={() => thread.zoom(m.span, 200)}
					>
						{m.label}
					</button>
				))}
			</div>
		</div>
	);
}

/** Beside the flower: closes the stretch, or comes back to today. */
function Way() {
	const { day, from, len, today } = useThread();
	if (len > 1)
		return (
			<button
				type="button"
				className="b-way"
				aria-label={`Close the stretch ${stretch(from, day)}`}
				onClick={() => thread.setLen(1)}
			>
				{len} days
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
			Today
			<ArrowRight aria-hidden />
		</button>
	);
}

export function Ruler({
	load,
	marks,
	phone,
}: {
	load: Series | null;
	marks: Mark[];
	phone: boolean;
}) {
	const H = GRASS + (phone ? 66 : 76);
	const canvas = useCanvas(
		(g, v) => ruler(g, v, H, load, marks, phone ? 58 : 40),
		H,
	);
	const plot = useRef<HTMLDivElement>(null);
	useScrub(plot, { wheelZooms: true });
	const [open, setOpen] = useState(false);
	return (
		<div className="b-dock-row">
			{phone && (
				<div className="b-lens" data-open={open || undefined}>
					<Zoom />
				</div>
			)}
			<div className="b-ruler" style={{ height: H }}>
				<div ref={plot} className="b-ruler-hit">
					<canvas ref={canvas} aria-hidden />
				</div>
				<Leaf />
				<Wheel />
				<Way />
				{phone && (
					<button
						type="button"
						className="b-loupe"
						aria-label="Change how much time is in view"
						aria-expanded={open}
						onClick={() => setOpen(!open)}
					>
						<ZoomIn aria-hidden />
					</button>
				)}
			</div>
			{!phone && (
				<div className="b-dock-side">
					<Zoom />
				</div>
			)}
		</div>
	);
}
