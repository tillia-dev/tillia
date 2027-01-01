/** The lanes with more to say than a line: nights, the heart, training, the
 *  cycle, and the days a blood test or a document belongs to. */
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { ActivityKind } from "@/api/activities.query";
import { documentsOptions } from "@/api/documents.query";
import { t } from "@/i18n";
import { formatNumber, formatShort } from "@/i18n/format";
import { KIND_LABELS } from "@/lib/documents";
import { SPORTS } from "@/lib/sports";
import { type CycleView, phaseOn } from "./cycle-data";
import {
	axis,
	bars,
	box,
	type Ctx,
	Fit,
	flower,
	type Ink,
	ink,
	levelOf,
	line,
	measure,
	setAsleep,
	write,
} from "./draw";
import { hourly, thread, usePeek, type View } from "./engine";
import { type Night, useHeartHours, useNightsInView } from "./hours";
import {
	type Act,
	actsIn,
	type Fitness,
	type Series,
	totals,
	useSignals,
} from "./series";
import { useSaid } from "./signals";
import { Figure, Lane } from "./strip";
import { clock, dayOf, hm } from "./time";

type Size = { h: number; tall: number };

/* Nights */

const DEPTH = { awake: 0, rem: 1, light: 2, deep: 3 } as const;
export const STAGE_INK = {
	deep: "deep",
	light: "light",
	rem: "rem",
	awake: "awake",
} as const satisfies Record<keyof typeof DEPTH, Ink>;

/** A night at its real hours: one block per stretch, deeper is lower, the
 *  blocks tied together by a thread. */
export function hypnogram(
	g: Ctx,
	n: Night,
	x: (t: number) => number,
	top: number,
	bottom: number,
	gap = 1,
) {
	const c = ink();
	const lane = (bottom - top) / 4;
	g.strokeStyle = c.soft;
	g.lineWidth = 1;
	g.beginPath();
	n.stages.forEach((s, i) => {
		const next = n.stages[i + 1];
		if (!next) return;
		const at = Math.round(x(s.end)) - 0.5;
		g.moveTo(at, top + (DEPTH[s.stage] + 0.5) * lane);
		g.lineTo(at, top + (DEPTH[next.stage] + 0.5) * lane);
	});
	const before = g.globalAlpha;
	g.globalAlpha = before * 0.4;
	g.stroke();
	g.globalAlpha = before;
	for (const s of n.stages) {
		const a = x(s.start);
		const b = x(s.end);
		box(
			g,
			a,
			top + DEPTH[s.stage] * lane + lane * 0.12,
			Math.max(1.5, b - a - gap),
			lane * 0.76,
			b - a > 9 ? 3 : 1.5,
		);
		g.fillStyle = c[STAGE_INK[s.stage]];
		g.fill();
	}
}

const STAGES = [
	"sleep_deep_hours",
	"sleep_light_hours",
	"sleep_rem_hours",
	"sleep_awake_hours",
] as const;

export function SleepLane({
	h,
	tall,
	hero = false,
	to,
}: Size & { hero?: boolean; to?: string }) {
	const got = useSignals([...STAGES, "sleep_total_hours", "sleep_score"]);
	const nights = useNightsInView();
	useEffect(() => setAsleep(nights), [nights]);
	const fit = useRef(new Fit());
	const said = useSaid(got.sleep_total_hours, hm);
	const { day, len } = usePeek();
	const score = got.sleep_score?.at(day);
	return (
		<Lane
			name={t("lanes.sleep.name")}
			to={to}
			h={h}
			tall={tall}
			className={hero ? "b-lane-hero" : ""}
			draw={(g, v, high) => {
				const c = ink();
				const near = nights.length ? hourly(v) : 0;
				const total = got.sleep_total_hours;
				if (!total) return;
				g.save();
				g.beginPath();
				g.rect(0, 0, v.W, high);
				g.clip();
				if (near < 1) {
					const split =
						got.sleep_deep_hours &&
						got.sleep_light_hours &&
						got.sleep_rem_hours &&
						got.sleep_awake_hours;
					const parts = split
						? [
								{ s: split && got.sleep_deep_hours, color: c.deep },
								{ s: got.sleep_light_hours, color: c.light },
								{ s: got.sleep_rem_hours, color: c.rem },
								{ s: got.sleep_awake_hours, color: c.awake },
							]
						: [{ s: total, color: c.light }];
					g.save();
					if (near > 0) {
						// Bars settle into their nights as the hours open up.
						g.translate(0, high * near * 0.4);
					}
					const y = bars(g, v, {
						parts: parts.flatMap((p) =>
							p.s ? [{ s: p.s, color: p.color }] : [],
						),
						fit: fit.current,
						top: hero ? 34 : 24,
						bottom: high - 1,
						sum: false,
						least: 8,
						dim: 0.82,
						alpha: 1 - near,
						ticks: hero ? 5 : 3,
					});
					axis(
						g,
						v,
						fit.current,
						y,
						(n) => t("common.hours", { h: formatShort(n) }),
						{
							skipZero: true,
							rules: hero,
						},
					);
					g.restore();
				}
				if (near > 0) {
					g.globalAlpha = near;
					for (const n of nights) {
						hypnogram(g, n, v.x, 26, high - 8);
						if (v.ppd > 190) {
							write(g, clock(n.start), v.x(n.start) - 6, high - 16, {
								align: "right",
							});
							write(g, clock(n.end), v.x(n.end) + 6, high - 16);
						}
					}
				}
				g.restore();
			}}
			figure={
				<Figure
					value={said.value}
					side={said.side}
					note={
						len === 1 && score !== undefined
							? t("lanes.sleep.score", {
									score: Math.round(score),
									side: said.side ?? "within",
								})
							: said.note
					}
				/>
			}
		/>
	);
}

/* The heart */

/** Resting heart rate by the day; up close, the heart rate hour by hour. */
export function HeartLane({ h, tall }: Size) {
	const { resting_heart_rate: s } = useSignals(["resting_heart_rate"]);
	const hours = useHeartHours();
	const fit = useRef(new Fit());
	const said = useSaid(s, (v) => formatNumber(v));
	return (
		<Lane
			name={t("lanes.restingHeartRate")}
			to="/metric/resting-heart-rate"
			h={h}
			tall={tall}
			draw={(g, v, high) => {
				if (!s) return;
				const c = ink();
				const near = hours.length ? hourly(v) : 0;
				const peak =
					near > 0.02
						? Math.max(
								...hours
									.filter((p) => {
										const x = v.x(p.at);
										return x > 0 && x < v.W;
									})
									.map((p) => p.bpm),
								60,
							)
						: 0;
				const y = line(g, v, s, {
					color: c.roof,
					fit: fit.current,
					least: 8,
					top: 26,
					bottom: high - 10,
					band: "usual",
					ticks: 2,
					alpha: 1 - near * 0.7,
					include: near > 0.02 ? [40, peak] : [],
				});
				if (near > 0) {
					g.globalAlpha = near;
					g.strokeStyle = c.roof;
					g.lineWidth = 1.5;
					g.lineJoin = "round";
					g.beginPath();
					let last = 0;
					for (const p of hours) {
						if (p.at - last < 2.5 / 24) g.lineTo(v.x(p.at), y(p.bpm));
						else g.moveTo(v.x(p.at), y(p.bpm));
						last = p.at;
					}
					g.stroke();
					g.globalAlpha = 1;
				}
				axis(g, v, fit.current, y, (n) => formatShort(n));
			}}
			figure={
				<Figure
					value={said.value}
					unit="bpm"
					note={said.note}
					side={said.side}
				/>
			}
		/>
	);
}

/* Training */

export const SPORT_INK: Record<ActivityKind, Ink> = {
	running: "sky",
	trail_running: "leaf",
	cycling: "straw",
	swimming: "teal",
	strength_training: "plum",
	walking: "roof",
	other: "stone",
};

/** Training load by day (Garmin's own figure); up close, each session at the
 *  hour it happened, named. */
export function TrainLane({
	h,
	tall,
	acts,
	fitness,
}: Size & { acts: Act[]; fitness: Fitness | undefined }) {
	const fit = useRef(new Fit());
	const { day, from, len } = usePeek();
	const load = totals(acts, "load");
	const mine = actsIn(acts, from, day);
	const hours = mine.reduce((n, a) => n + a.hours, 0);
	const total = mine.reduce((n, a) => n + (a.load ?? 0), 0);
	const names = mine.map((a) => SPORTS[a.kind].label);
	const fatigue = fitness?.fatigue.at(day);
	return (
		<Lane
			name={t("lanes.training.name")}
			to="/exercise"
			h={h}
			tall={tall}
			draw={(g, v, high) => {
				if (acts.length === 0) return;
				const c = ink();
				const near = hourly(v);
				if (near < 1) {
					bars(g, v, {
						parts: [{ s: load, color: c.straw }],
						fit: fit.current,
						top: 24,
						bottom: high - 1,
						sum: true,
						least: 40,
						dim: 0.8,
						ticks: 2,
						alpha: 1 - near,
					});
				}
				if (near > 0) sessions(g, v, high, acts, near);
			}}
			figure={
				<Figure
					value={mine.length ? hm(hours) : null}
					none={t("lanes.training.restDay")}
					note={
						mine.length === 0
							? fatigue === undefined
								? "\u00a0"
								: t("lanes.training.noSessions")
							: len > 1
								? t("lanes.training.sessionsLoad", {
										n: mine.length,
										load: Math.round(total),
									})
								: total
									? t("lanes.training.sportsLoad", {
											sports: [...new Set(names)].join(", "),
											load: Math.round(total),
										})
									: [...new Set(names)].join(", ")
					}
				/>
			}
		/>
	);
}

/** Sessions as blocks from their start to their end. */
export function sessions(
	g: Ctx,
	v: View,
	high: number,
	acts: Act[],
	alpha: number,
) {
	const c = ink();
	g.fillStyle = c.line;
	g.fillRect(0, high - 1, v.W, 1);
	const seen = acts.filter((a) => {
		const x = v.x(a.start);
		return x > -200 && x < v.W + 20;
	});
	const most = Math.max(60, ...seen.map((a) => a.load ?? 0));
	g.globalAlpha = alpha;
	for (const a of seen) {
		const tall = Math.max(10, ((a.load ?? 0) / most) * (high - 44));
		const x = v.x(a.start);
		const w = Math.max(5, a.length * v.ppd);
		box(g, x, high - 1 - tall, w, tall, [3, 3, 0, 0]);
		g.fillStyle = c[SPORT_INK[a.kind]];
		g.fill();
		if (v.ppd > 110) {
			write(g, a.name, x, high - tall - 12, { weight: 600, color: c.ink });
		}
	}
	g.globalAlpha = 1;
}

/* The cycle */

const FLOW = { spotting: 0.35, light: 0.55, medium: 0.8, heavy: 1 } as const;

/** Period, fertile window and ovulation as one ribbon. What hasn't happened
 *  yet is an outline. */
export function ribbon(
	g: Ctx,
	v: View,
	view: CycleView,
	top: number,
	bottom: number,
) {
	const c = ink();
	const mid = (top + bottom) / 2;
	const tall = bottom - top;
	const block = (a: number, b: number, t: number, solid: boolean) => {
		const x0 = v.x(a);
		const w = Math.max(1.5, (b - a) * v.ppd - (v.ppd > 8 ? 1.5 : 0));
		box(g, x0, bottom - t, w, t, v.ppd > 8 ? 3 : 1);
		g.fillStyle = c.berry;
		if (solid) g.fill();
		else {
			g.setLineDash([3, 3]);
			g.strokeStyle = c.berry;
			g.lineWidth = 1.5;
			g.stroke();
			g.setLineDash([]);
		}
	};
	for (const cy of view.cycles) {
		if (v.x(cy.end + 6) < -20 || v.x(cy.start) > v.W + 20) continue;
		// The thread of the cycle itself, a gap where one ends.
		g.fillStyle = c.soft;
		g.globalAlpha = 0.45;
		g.fillRect(
			v.x(cy.start),
			mid - 0.5,
			(cy.end - cy.start) * v.ppd - Math.min(3, v.ppd),
			1,
		);
		g.globalAlpha = 1;
		if (cy.fertile) {
			const [a, b] = cy.fertile;
			const x = v.x(a);
			const w = (b + 1 - a) * v.ppd - 1;
			box(g, x, top + tall * 0.18, w, tall * 0.64, 99);
			g.fillStyle = c.skypale;
			g.fill();
			g.strokeStyle = c.sky;
			g.lineWidth = 1.25;
			if (!cy.confirmed) g.setLineDash([3, 3]);
			g.stroke();
			g.setLineDash([]);
		}
		for (let d = cy.start; d < cy.start + Math.max(cy.period, 8); d++) {
			const flow = view.days.get(d)?.flow;
			const t =
				flow && flow !== "none"
					? FLOW[flow]
					: d < cy.start + cy.period
						? 0.8
						: 0;
			if (t && d < cy.end && d <= thread.today) block(d, d + 1, tall * t, true);
		}
		if (cy.ovulation !== null && v.ppd > 2.2)
			flower(
				g,
				v.x(cy.ovulation + 0.5),
				mid,
				Math.min(11, 4 + v.ppd * 0.4),
				c.petal,
				0,
				c.ink,
			);
		if (v.ppd > 16)
			for (
				let d = Math.max(cy.start, Math.floor(v.at - v.N / v.ppd));
				d < Math.min(cy.end, v.at + (v.W - v.N) / v.ppd + 1);
				d++
			) {
				if (d === cy.ovulation) continue;
				const n = d - cy.start + 1;
				if (v.ppd < 30 && n % 7 !== 0 && n !== 1) continue;
				const onRed = n <= cy.period && d <= thread.today;
				write(g, String(n), v.x(d + 0.5), onRed ? bottom - 9 : mid, {
					align: "center",
					size: 10,
					weight: 600,
					color: onRed ? c.paper : c.soft,
					halo: onRed ? null : c.paper,
				});
			}
	}
	if (view.next !== null && view.next > thread.today) {
		for (let d = 0; d < 4; d++)
			block(view.next + d, view.next + d + 1, tall * 0.8, false);
		if (v.x(view.next + 4) < v.W && v.ppd > 8)
			write(g, t("lanes.cycle.expected"), v.x(view.next), top - 6, {
				color: c.berry,
			});
	}
}

export function CycleLane({
	h,
	tall,
	view,
	to,
}: Size & { view: CycleView; to?: string }) {
	const { day, from, len } = usePeek();
	const now = phaseOn(view, day);
	const days = Array.from(
		{ length: len },
		(_, i) => phaseOn(view, from + i)?.phase,
	).filter((phase) => phase === "period").length;
	return (
		<Lane
			name={t("lanes.cycle.name")}
			to={to}
			h={h}
			tall={tall}
			draw={(g, v, high) => ribbon(g, v, view, high - 34, high - 8)}
			figure={
				len > 1 ? (
					<Figure
						value={formatNumber(days)}
						unit={t("lanes.cycle.daysUnit", { n: days })}
						note={t("lanes.cycle.periodDays")}
					/>
				) : (
					<Figure
						value={now ? t("lanes.cycle.day", { n: now.day }) : null}
						note={now ? now.name : t("lanes.cycle.noneLogged")}
					/>
				)
			}
		/>
	);
}

/* Blood tests and documents */

export type Mark = {
	day: number;
	id: string;
	title: string;
	kind: keyof typeof KIND_LABELS;
	detail: string;
	review: boolean;
};

export function useMarks(): Mark[] {
	const { data } = useQuery(documentsOptions({}));
	return useMemo(
		() =>
			(data ?? []).flatMap((d) =>
				d.documentDate
					? [
							{
								day: dayOf(d.documentDate),
								id: d.id,
								title: d.title,
								kind: d.kind,
								detail: d.resultCount
									? t("lanes.marks.results", { n: d.resultCount })
									: KIND_LABELS[d.kind],
								review: d.status === "needs-review" && d.pendingCount > 0,
							},
						]
					: [],
			),
		[data],
	);
}

/** A blood test is a flower, any other paper a leaf. */
export function markSign(
	g: Ctx,
	x: number,
	y: number,
	m: Pick<Mark, "kind">,
	r = 9,
) {
	const c = ink();
	if (m.kind === "lab") {
		flower(g, x, y, r, c.petal, 0, c.ink);
		return;
	}
	g.beginPath();
	g.moveTo(x, y + r);
	g.quadraticCurveTo(x - r * 1.15, y - r * 0.1, x, y - r);
	g.quadraticCurveTo(x + r * 1.15, y - r * 0.1, x, y + r);
	g.fillStyle = c.leaf;
	g.fill();
	g.lineWidth = 1;
	g.strokeStyle = c.paper;
	g.beginPath();
	g.moveTo(x, y + r * 0.7);
	g.lineTo(x, y - r * 0.5);
	g.stroke();
}

/** Where a label starts, moved past the stem if it would run into it. */
export const besideStem = (v: View, x: number, w: number) =>
	x < v.N + 9 && x + w > v.N - 6 ? v.N + 9 : x;

export function MarksLane({
	h,
	tall,
	name = t("lanes.marks.name"),
	to = "/records",
	only,
}: Size & { name?: string; to?: string; only?: (m: Mark) => boolean }) {
	const all = useMarks();
	const marks = useMemo(() => (only ? all.filter(only) : all), [all, only]);
	const { day, from, len } = usePeek();
	const navigate = useNavigate();
	const here = marks.filter((m) => m.day >= from && m.day <= day);
	const last = marks
		.filter((m) => m.day <= day)
		.sort((a, b) => b.day - a.day)[0];
	const shown = here[0] ?? last;
	const onTap = useCallback(
		(day: number) => {
			// On a mark already under the stem, a click opens it.
			const reach = Math.ceil(12 / (thread.W / thread.span));
			const near = marks
				.filter((m) => Math.abs(m.day - day) <= reach)
				.sort((a, b) => Math.abs(a.day - day) - Math.abs(b.day - day))[0];
			if (!near) return false;
			if (near.day === thread.snap.day)
				void navigate({
					to: "/records/$documentId",
					params: { documentId: near.id },
				});
			else thread.go(near.day, 160);
			return true;
		},
		[marks, navigate],
	);
	return (
		<Lane
			name={name}
			to={to}
			h={h}
			tall={tall}
			onTap={onTap}
			draw={(g, v, high) => {
				const c = ink();
				const y = high - 18;
				g.fillStyle = c.line;
				g.fillRect(0, y, v.W, 1);
				const seen = marks
					.filter((m) => v.x(m.day) > -200 && v.x(m.day) < v.W + 20)
					.sort((a, b) => a.day - b.day);
				seen.forEach((m, i) => {
					const x = v.x(m.day + 0.5);
					const next = seen[i + 1];
					const room = (next ? v.x(next.day) : v.W) - x - 26;
					const w = measure(g, m.title, 12);
					// Its start is off the paper: the end alone says nothing.
					if (x > 0 && w < room && levelOf(v.ppd) !== "month")
						write(g, m.title, besideStem(v, x + 15, w), y, {
							size: 12,
							color: c.ink,
						});
					markSign(g, x, y, m);
				});
			}}
			figure={
				len > 1 && here.length > 1 ? (
					<Figure
						value={formatNumber(here.length)}
						unit={t("lanes.marks.papersUnit")}
						note={t("lanes.marks.inStretch")}
					/>
				) : (
					<p className="b-note b-note-solo b-note-mark">
						{shown ? (
							<>
								<strong>{shown.title}</strong>
								<span>
									{shown.day === day
										? shown.detail
										: t("lanes.marks.daysBefore", { n: day - shown.day })}
								</span>
							</>
						) : (
							t("lanes.marks.none")
						)}
					</p>
				)
			}
		/>
	);
}

export type { Series };
