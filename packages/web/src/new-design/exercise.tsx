import { Link } from "@tanstack/react-router";
import { type ReactNode, useMemo, useRef, useState } from "react";
import type { ActivityKind } from "@/api/activities.query";
import { formatDuration } from "@/lib/activity";
import { docsUrl } from "@/lib/docs";
import { formatForm } from "@/lib/fitness";
import {
	formatSportDistance,
	formatSportSpeed,
	SPORT_ORDER,
	SPORTS,
} from "@/lib/sports";
import {
	axis,
	bars,
	bead,
	bounds,
	box,
	Fit,
	ink,
	levelOf,
	line,
	scale,
	visible,
	weights,
	write,
} from "./draw";
import { hourly, thread, usePeek, useSettled, useThread } from "./engine";
import { SPORT_INK, sessions } from "./lanes";
import { Entry, usePage } from "./page";
import {
	type Act,
	actsIn,
	binAt,
	type Fitness,
	LEVELS,
	totals,
	useActs,
	useFitness,
} from "./series";
import { Figure, Lane, Strip } from "./strip";
import {
	clock,
	dateLong,
	dateOf,
	dayMonthShort,
	hm,
	monthLong,
	monthShort,
	monthStart,
	stretch,
	weekday,
	weekdayShort,
	yearOf,
} from "./time";

/** The day, week or month under the stem, by what the strip can show. */
function useBin() {
	const { day, from, len } = usePeek();
	useSettled();
	if (len > 1) return { from, to: day, words: `In ${len} days` };
	const level = levelOf(thread.W / thread.span);
	const [a, b] = binAt(day, level);
	return {
		from: a,
		to: b - 1,
		words:
			level === "day"
				? "This day"
				: level === "week"
					? `Week of ${dayMonthShort(a)}`
					: `${monthLong(a)} ${yearOf(a)}`,
	};
}

export function ExercisePage() {
	usePage("exercise", { wide: 125, phone: 62 });
	const { acts, isPending, isError } = useActs();
	const { first } = useThread();
	const fitness = useFitness(first);
	const [only, setOnly] = useState<ActivityKind | null>(null);
	const kinds = useMemo(
		() => SPORT_ORDER.filter((k) => acts.some((a) => a.kind === k)),
		[acts],
	);

	if (isError && acts.length === 0)
		return (
			<Entry title="Exercise">
				<p role="alert">Couldn't load your activities; try again.</p>
			</Entry>
		);
	if (!isPending && acts.length === 0)
		return (
			<Entry title="No exercise yet">
				<p>
					Activities arrive from Garmin once it's connected in{" "}
					<Link to="/settings/integrations">Settings</Link>.
				</p>
			</Entry>
		);

	return (
		<>
			<Entry over={<Over />} title={<Did acts={acts} />}>
				<Week acts={acts} />
			</Entry>
			<Strip label="Training over time" averaged={false}>
				<Volume acts={acts} kinds={kinds} only={only} />
				{kinds.map((k) => (
					<SportLane
						key={k}
						kind={k}
						acts={acts}
						only={only}
						onOnly={setOnly}
					/>
				))}
				{fitness && <FitnessLane fitness={fitness} />}
				{fitness && <FormLane fitness={fitness} />}
			</Strip>
			<List acts={acts} only={only} />
		</>
	);
}

function Over() {
	const { day, from, len } = useThread();
	return (
		<>
			Exercise,{" "}
			{len > 1 ? stretch(from, day) : `${weekday(day)} ${dayMonthShort(day)}`}
		</>
	);
}

function Did({ acts }: { acts: Act[] }) {
	const { day, from, len } = useThread();
	const mine = actsIn(acts, from, day);
	const hours = mine.reduce((n, a) => n + a.hours, 0);
	if (len > 1)
		return (
			<>
				{mine.length} {mine.length === 1 ? "session" : "sessions"}, {hm(hours)}
			</>
		);
	const one = mine[0];
	if (!one) return <>Rest day</>;
	if (mine.length > 1)
		return (
			<>
				{mine.length} sessions, {hm(hours)}
			</>
		);
	return (
		<span className="b-did">
			<span>{one.name}</span>
			<span>
				{one.km ? formatSportDistance(one.kind, one.km * 1000) : hm(one.hours)}
			</span>
		</span>
	);
}

function Week({ acts }: { acts: Act[] }) {
	const { day, from, len } = useThread();
	const n = len > 1 ? len : 7;
	const start = len > 1 ? from : day - 6;
	const sum = (a: number, b: number) => {
		const list = actsIn(acts, a, b);
		return { n: list.length, h: list.reduce((t, x) => t + x.hours, 0) };
	};
	const now = sum(start, day);
	const before = sum(start - n, start - 1);
	const gap = now.h - before.h;
	return (
		<p>
			{len > 1
				? "The stretch before it, just as long, held "
				: `${hm(now.h)} over ${now.n} ${now.n === 1 ? "session" : "sessions"} in the 7 days to here, `}
			{len > 1
				? `${before.n} sessions and ${hm(before.h)}: ${hm(Math.abs(gap))} ${gap >= 0 ? "less" : "more"} than this one.`
				: Math.abs(gap) < 1 / 30
					? "the same as the 7 before."
					: `${hm(Math.abs(gap))} ${gap > 0 ? "more" : "less"} than the 7 before.`}
		</p>
	);
}

function Volume({
	acts,
	kinds,
	only,
}: {
	acts: Act[];
	kinds: ActivityKind[];
	only: ActivityKind | null;
}) {
	const fit = useRef(new Fit());
	const bin = useBin();
	const shown = only ? [only] : kinds;
	const total = totals(acts, "hours", shown).over(bin.from, bin.to)?.sum ?? 0;
	return (
		<Lane
			name={<span>{only ? SPORTS[only].label : "All sports"}</span>}
			h={150}
			tall={210}
			draw={(g, v, high) => {
				const near = hourly(v);
				if (near < 1) {
					const y = bars(g, v, {
						parts: shown.map((k) => ({
							s: totals(acts, "hours", [k]),
							color: ink()[SPORT_INK[k]],
						})),
						fit: fit.current,
						top: 34,
						bottom: high - 1,
						sum: true,
						least: 1,
						dim: 0.78,
						ticks: 4,
						alpha: 1 - near,
					});
					axis(g, v, fit.current, y, (n) => `${n}h`, {
						skipZero: true,
						rules: true,
					});
				}
				if (near > 0)
					sessions(
						g,
						v,
						high,
						acts.filter((a) => shown.includes(a.kind)),
						near,
					);
			}}
			figure={<Figure big value={hm(total)} note={bin.words} />}
		/>
	);
}

/** One sport's sessions as beads, larger for longer. Its name picks it out. */
function SportLane({
	kind,
	acts,
	only,
	onOnly,
}: {
	kind: ActivityKind;
	acts: Act[];
	only: ActivityKind | null;
	onOnly: (k: ActivityKind | null) => void;
}) {
	const bin = useBin();
	const mine = useMemo(() => acts.filter((a) => a.kind === kind), [acts, kind]);
	const s = totals(acts, "hours", [kind]);
	const total = s.over(bin.from, bin.to)?.sum ?? 0;
	const off = only !== null && only !== kind;
	return (
		<Lane
			className={`b-lane-sport ${off ? "b-off" : ""}`}
			name={
				<button
					type="button"
					aria-pressed={only === kind}
					title={only === kind ? "Show every sport" : "Show only this sport"}
					onClick={() => onOnly(only === kind ? null : kind)}
				>
					<i style={{ background: `var(--b-${SPORT_INK[kind]})` }} />
					{SPORTS[kind].label}
				</button>
			}
			h={26}
			tall={38}
			draw={(g, v, high) => {
				const c = ink();
				const y = high / 2;
				g.fillStyle = c.line;
				g.fillRect(0, Math.round(y), v.W, 1);
				g.fillStyle = c[SPORT_INK[kind]];
				const w = weights(v);
				const beads = w.day + w.week;
				if (beads > 0.02) {
					const small = v.ppd < 5 ? 0.55 : 0.85;
					for (const a of mine) {
						const x = v.x(v.ppd > 90 ? a.start + a.length / 2 : a.day + 0.5);
						if (x < -20 || x > v.W + 20) continue;
						const r = Math.max(
							2,
							Math.sqrt(Math.max(a.hours, 0.1)) * 9 * small,
						);
						g.globalAlpha =
							beads * (a.day >= v.from && a.day <= v.to ? 1 : 0.68);
						g.beginPath();
						g.arc(x, y, Math.min(r, high / 2 - 2), 0, Math.PI * 2);
						g.fill();
					}
				}
				if (w.month > 0.02)
					for (const b of visible(
						totals(acts, "hours", [kind]).bins("month"),
						v,
					)) {
						if (!b.sum) continue;
						const r = Math.min(high / 2 - 3, Math.sqrt(b.sum) * 3);
						g.globalAlpha = w.month * 0.8;
						g.beginPath();
						g.arc(v.x((b.start + b.end) / 2), y, r, 0, Math.PI * 2);
						g.fill();
					}
				g.globalAlpha = 1;
			}}
			figure={<p className="b-row-fig">{total > 0 ? hm(total) : "None"}</p>}
		/>
	);
}

/** Fitness and fatigue on one scale, named where they meet the stem. */
function FitnessLane({ fitness }: { fitness: Fitness }) {
	const fit = useRef(new Fit());
	const { day } = usePeek();
	const f = fitness.fitness.at(day);
	const t = fitness.fatigue.at(day);
	return (
		<Lane
			name="Fitness and fatigue"
			h={140}
			tall={190}
			className="b-lane-break"
			draw={(g, v, high) => {
				const c = ink();
				const level = levelOf(v.ppd);
				let max = 0;
				for (const s of [fitness.fitness, fitness.fatigue])
					for (const b of visible(s.bins(level), v)) max = Math.max(max, b.max);
				const b = bounds(0, max, 10, 4);
				fit.current.to(b.lo, b.hi, b.ticks);
				const o = {
					fit: fit.current,
					least: 10,
					top: 32,
					bottom: high - 12,
					follow: true,
					bare: true,
				};
				const y = scale(fit.current, o.top, o.bottom);
				axis(g, v, fit.current, y, String, { rules: true });
				if (fitness.settledOn !== null) {
					// The first weeks are still finding their level.
					const x = v.x(fitness.settledOn);
					if (x > 0) {
						g.fillStyle = c.line;
						for (let i = v.x(fitness.fitness.first); i < x; i += 6)
							g.fillRect(i, o.top, 1, o.bottom - o.top);
						write(g, "Still settling", x - 6, o.top + 8, { align: "right" });
					}
				}
				const dots = { ...o, bead: false };
				g.save();
				line(g, v, fitness.fatigue, { ...dots, color: c.roof, weight: 1.5 });
				line(g, v, fitness.fitness, { ...dots, color: c.grass, weight: 3 });
				g.restore();
				bead(g, v, fitness.fatigue, y, c.roof);
				bead(g, v, fitness.fitness, y, c.grass);
				// Each line is named beside the stem, pushed apart when they cross.
				const fa = fitness.fatigue.at(v.to);
				const fi = fitness.fitness.at(v.to);
				if (v.hover === null && fa !== undefined && fi !== undefined) {
					let [ya, yi] = [y(fa), y(fi)];
					if (Math.abs(ya - yi) < 16) {
						const mid = (ya + yi) / 2;
						const s = ya <= yi ? -8 : 8;
						ya = mid + s;
						yi = mid - s;
					}
					write(g, "Fatigue", v.N + 12, ya, {
						color: c.roof,
						weight: 600,
						size: 13,
					});
					write(g, "Fitness", v.N + 12, yi, {
						color: c.grass,
						weight: 600,
						size: 13,
					});
				}
			}}
			figure={
				<dl className="b-pairs">
					<div>
						<dt>Fitness</dt>
						<dd>{f === undefined ? "–" : Math.round(f)}</dd>
					</div>
					<div>
						<dt>Fatigue</dt>
						<dd>{t === undefined ? "–" : Math.round(t)}</dd>
					</div>
				</dl>
			}
		/>
	);
}

/** Form: how far fitness stands above or below fatigue. */
function FormLane({ fitness }: { fitness: Fitness }) {
	const fit = useRef(new Fit());
	const { day } = usePeek();
	const f = fitness.fitness.at(day);
	const t = fitness.fatigue.at(day);
	const form =
		f !== undefined && t !== undefined ? Math.round(f) - Math.round(t) : null;
	return (
		<Lane
			name="Form"
			h={84}
			tall={104}
			draw={(g, v, high) => {
				const c = ink();
				const main = levelOf(v.ppd);
				let most = 10;
				for (const b of visible(fitness.form.bins(main), v))
					most = Math.max(most, Math.abs(b.mean));
				fit.current.to(-most * 1.05, most * 1.05);
				const y = scale(fit.current, 18, high - 6);
				const zero = Math.round(y(0));
				const w = weights(v);
				for (const level of LEVELS) {
					if (w[level] < 0.02) continue;
					for (const b of visible(fitness.form.bins(level), v)) {
						const x = v.x(b.start);
						const wide = v.x(b.end) - x;
						const at = y(b.mean);
						const on =
							(v.hover ?? v.to) >= b.start && (v.hover ?? v.to) < b.end;
						g.globalAlpha = w[level] * (on ? 1 : 0.62);
						box(
							g,
							x + wide * 0.1,
							Math.min(at, zero),
							Math.max(0.8, wide * 0.8),
							Math.abs(at - zero),
							1,
						);
						g.fillStyle = b.mean >= 0 ? c.grass : c.roof;
						g.fill();
					}
				}
				g.globalAlpha = 1;
				g.fillStyle = c.soft;
				g.fillRect(0, zero, v.W, 1);
				write(g, "Fitness higher", v.W - 6, zero - 12, { align: "right" });
				write(g, "Fatigue higher", v.W - 6, zero + 12, { align: "right" });
			}}
			figure={
				<Figure
					value={f !== undefined && t !== undefined ? formatForm(f, t) : null}
					note={
						form === null
							? "\u00a0"
							: form > 0
								? "Fitness above fatigue"
								: form < 0
									? "Fatigue above fitness"
									: "Even"
					}
				/>
			}
		/>
	);
}

/* The list */

const STEP = 24;

function List({ acts, only }: { acts: Act[]; only: ActivityKind | null }) {
	const { day, from, len } = useSettled();
	const [more, setMore] = useState(0);
	const all = acts.filter(
		(a) =>
			a.day <= day &&
			(len === 1 || a.day >= from) &&
			(!only || a.kind === only),
	);
	const shown = all.slice(-(STEP + more)).reverse();
	const groups: { month: number; list: Act[] }[] = [];
	for (const a of shown) {
		const month = monthStart(a.day);
		const g = groups.at(-1);
		if (g?.month === month) g.list.push(a);
		else groups.push({ month, list: [a] });
	}
	const href = docsUrl("features/fitness");
	return (
		<section className="b-list-page" aria-label="Activities">
			<div className="b-list-top">
				<h2>
					{len > 1
						? `In ${stretch(from, day)}`
						: `Up to ${weekday(day)} ${dateLong(day)}`}
				</h2>
				<p>
					{all.length.toLocaleString("en-GB")}{" "}
					{all.length === 1 ? "activity" : "activities"}
					{href && (
						<>
							{" "}
							<a
								className="b-link"
								href={href}
								target="_blank"
								rel="noreferrer"
							>
								How fitness is worked out
							</a>
						</>
					)}
				</p>
			</div>
			{shown.length === 0 && (
				<p className="b-empty">
					No sessions here. Drag the chart to look elsewhere.
				</p>
			)}
			{groups.map((g) => (
				<section key={g.month} className="b-month">
					<h3>
						{monthLong(g.month)} <span>{yearOf(g.month)}</span>
					</h3>
					<ul>
						{g.list.map((a) => (
							<Row key={a.id} a={a} on={a.day === day} />
						))}
					</ul>
				</section>
			))}
			{all.length > shown.length && (
				<button
					type="button"
					className="b-more"
					onClick={() => setMore(more + 50)}
				>
					Show {Math.min(50, all.length - shown.length)} earlier
				</button>
			)}
		</section>
	);
}

function Row({ a, on }: { a: Act; on: boolean }) {
	const m = a.raw.metrics;
	const speed =
		m && "averageSpeedMps" in m ? (m.averageSpeedMps ?? null) : null;
	const cells: ReactNode[] = [
		a.km ? formatSportDistance(a.kind, a.km * 1000) : "",
		a.kind !== "strength_training" && speed
			? formatSportSpeed(a.kind, speed)
			: "",
		a.hr ? `${Math.round(a.hr)} bpm` : "",
		a.climb ? `${Math.round(a.climb)} m up` : "",
	];
	return (
		<li>
			<Link
				to="/exercise/$activityId"
				params={{ activityId: a.id }}
				className="b-act"
				data-on={on || undefined}
				onPointerEnter={(e) => {
					if (e.pointerType === "mouse") thread.setHover(a.day);
				}}
				onPointerLeave={() => thread.setHover(null)}
			>
				<span className="b-act-date">
					<b>{dateOf(a.day)}</b> {weekdayShort(a.day)}
					<span className="sr-only"> {monthShort(a.day)}</span>
				</span>
				<span className="b-act-mark" aria-hidden>
					<i
						style={{
							background: `var(--b-${SPORT_INK[a.kind]})`,
							width: Math.min(26, 7 + Math.sqrt(a.hours) * 11),
						}}
					/>
				</span>
				<span className="b-act-name">
					{a.name}
					<small>
						{SPORTS[a.kind].label}, {clock(a.start)}
					</small>
				</span>
				{cells.map((cell, i) => (
					<span key={i} className="b-act-cell">
						{cell}
					</span>
				))}
				<span className="b-act-time">{formatDuration(a.hours * 3600)}</span>
			</Link>
		</li>
	);
}
