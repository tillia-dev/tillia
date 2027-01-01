import { Link } from "@tanstack/react-router";
import { type ReactNode, useMemo, useRef, useState } from "react";
import type { ActivityKind } from "@/api/activities.query";
import { t } from "@/i18n";
import { formatDate, formatShort } from "@/i18n/format";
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
	DAY,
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
	if (len > 1)
		return { from, to: day, words: t("lanes.exercise.inDays", { n: len }) };
	const level = levelOf(thread.W / thread.span);
	const [a, b] = binAt(day, level);
	return {
		from: a,
		to: b - 1,
		words:
			level === "day"
				? t("lanes.exercise.thisDay")
				: level === "week"
					? t("lanes.exercise.weekOf", { date: dayMonthShort(a) })
					: formatDate(a * DAY, "monthYearLong", { utc: true }),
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
			<Entry title={t("lanes.exercise.title")}>
				<p role="alert">{t("lanes.exercise.loadError")}</p>
			</Entry>
		);
	if (!isPending && acts.length === 0)
		return (
			<Entry title={t("lanes.exercise.emptyTitle")}>
				<p>
					{t.rich("lanes.exercise.empty", {
						settings: (chunks) => (
							<Link to="/settings/integrations">{chunks}</Link>
						),
					})}
				</p>
			</Entry>
		);

	return (
		<>
			<Entry over={<Over />} title={<Did acts={acts} />}>
				<Week acts={acts} />
			</Entry>
			<Strip label={t("lanes.exercise.overTime")} averaged={false}>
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
	return len > 1
		? t("lanes.exercise.overStretch", { stretch: stretch(from, day) })
		: t("lanes.exercise.overDay", {
				weekday: weekday(day),
				date: dayMonthShort(day),
			});
}

function Did({ acts }: { acts: Act[] }) {
	const { day, from, len } = useThread();
	const mine = actsIn(acts, from, day);
	const hours = mine.reduce((n, a) => n + a.hours, 0);
	const one = mine[0];
	if (len > 1 || mine.length > 1)
		return t("lanes.exercise.sessionsHours", {
			n: mine.length,
			hours: hm(hours),
		});
	if (!one) return t("lanes.training.restDay");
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
				? t(
						gap >= 0
							? "lanes.exercise.stretchLess"
							: "lanes.exercise.stretchMore",
						{ n: before.n, hours: hm(before.h), gap: hm(Math.abs(gap)) },
					)
				: t("lanes.exercise.week", {
						hours: hm(now.h),
						n: now.n,
						gap: hm(Math.abs(gap)),
						change: Math.abs(gap) < 1 / 30 ? "same" : gap > 0 ? "more" : "less",
					})}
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
			name={
				<span>{only ? SPORTS[only].label : t("lanes.exercise.allSports")}</span>
			}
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
					axis(
						g,
						v,
						fit.current,
						y,
						(n) => t("common.hours", { h: formatShort(n, 2) }),
						{
							skipZero: true,
							rules: true,
						},
					);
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
					title={t(
						only === kind
							? "lanes.exercise.showEverySport"
							: "lanes.exercise.showOnlySport",
					)}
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
			figure={
				<p className="b-row-fig">
					{total > 0 ? hm(total) : t("lanes.exercise.noTime")}
				</p>
			}
		/>
	);
}

/** Fitness and fatigue on one scale, named where they meet the stem. */
function FitnessLane({ fitness }: { fitness: Fitness }) {
	const fit = useRef(new Fit());
	const { day } = usePeek();
	const f = fitness.fitness.at(day);
	const tired = fitness.fatigue.at(day);
	return (
		<Lane
			name={t("lanes.exercise.fitnessAndFatigue")}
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
				axis(g, v, fit.current, y, (n) => formatShort(n), { rules: true });
				if (fitness.settledOn !== null) {
					// The first weeks are still finding their level.
					const x = v.x(fitness.settledOn);
					if (x > 0) {
						g.fillStyle = c.line;
						for (let i = v.x(fitness.fitness.first); i < x; i += 6)
							g.fillRect(i, o.top, 1, o.bottom - o.top);
						write(g, t("lanes.exercise.settling"), x - 6, o.top + 8, {
							align: "right",
						});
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
					write(g, t("lanes.exercise.fatigue"), v.N + 12, ya, {
						color: c.roof,
						weight: 600,
						size: 13,
					});
					write(g, t("lanes.exercise.fitness"), v.N + 12, yi, {
						color: c.grass,
						weight: 600,
						size: 13,
					});
				}
			}}
			figure={
				<dl className="b-pairs">
					<div>
						<dt>{t("lanes.exercise.fitness")}</dt>
						<dd>{f === undefined ? "–" : Math.round(f)}</dd>
					</div>
					<div>
						<dt>{t("lanes.exercise.fatigue")}</dt>
						<dd>{tired === undefined ? "–" : Math.round(tired)}</dd>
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
	const tired = fitness.fatigue.at(day);
	const form =
		f !== undefined && tired !== undefined
			? Math.round(f) - Math.round(tired)
			: null;
	return (
		<Lane
			name={t("lanes.exercise.form")}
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
				write(g, t("lanes.exercise.fitnessHigher"), v.W - 6, zero - 12, {
					align: "right",
				});
				write(g, t("lanes.exercise.fatigueHigher"), v.W - 6, zero + 12, {
					align: "right",
				});
			}}
			figure={
				<Figure
					value={
						f !== undefined && tired !== undefined ? formatForm(f, tired) : null
					}
					note={
						form === null
							? "\u00a0"
							: form > 0
								? t("lanes.exercise.fitnessAbove")
								: form < 0
									? t("lanes.exercise.fatigueAbove")
									: t("lanes.exercise.even")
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
		<section
			className="b-list-page"
			aria-label={t("lanes.exercise.activities")}
		>
			<div className="b-list-top">
				<h2>
					{len > 1
						? t("lanes.exercise.inStretch", { stretch: stretch(from, day) })
						: t("lanes.exercise.upTo", {
								weekday: weekday(day),
								date: dateLong(day),
							})}
				</h2>
				<p>
					{t("lanes.exercise.count", { n: all.length })}
					{href && (
						<>
							{" "}
							<a
								className="b-link"
								href={href}
								target="_blank"
								rel="noreferrer"
							>
								{t("lanes.exercise.howFitness")}
							</a>
						</>
					)}
				</p>
			</div>
			{shown.length === 0 && (
				<p className="b-empty">{t("lanes.exercise.noneHere")}</p>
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
					{t("lanes.exercise.showEarlier", {
						n: Math.min(50, all.length - shown.length),
					})}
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
		a.hr ? t("lanes.exercise.bpm", { n: Math.round(a.hr) }) : "",
		a.climb ? t("lanes.exercise.climb", { n: Math.round(a.climb) }) : "",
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
						{t("lanes.exercise.sportTime", {
							sport: SPORTS[a.kind].label,
							time: clock(a.start),
						})}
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
