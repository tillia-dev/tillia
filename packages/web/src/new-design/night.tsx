/** Sleep: the night under the stem drawn at its real hours, over the lanes
 *  it belongs to. */
import { useQuery } from "@tanstack/react-query";
import {
	type PointerEvent,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { t } from "@/i18n";
import { formatNumber } from "@/i18n/format";
import { useSettled, useThread } from "./engine";
import { type Night, nightOf, nightOptions } from "./hours";
import { SleepLane, TrainLane } from "./lanes";
import { Entry, usePage } from "./page";
import { useActs, useFitness, useSignals } from "./series";
import { SignalLane } from "./signals";
import { Roll, Strip } from "./strip";
import { clock, dayMonth, hm, stretch, tag, weekday } from "./time";

const STAGES = ["awake", "rem", "light", "deep"] as const;
type Stage = (typeof STAGES)[number];
const LANE = Object.fromEntries(STAGES.map((s, i) => [s, i])) as Record<
	Stage,
	number
>;

export function SleepPage() {
	usePage("sleep", { wide: 44, phone: 20 });
	const { first } = useThread();
	const { acts } = useActs();
	const fitness = useFitness(first);
	return (
		<>
			<Entry over={<Over />} title={<Title />}>
				<Said />
			</Entry>
			<NightNow />
			<Strip label={t("design.night.strip")} className="b-fill">
				<SleepLane h={110} tall={168} hero />
				<SignalLane
					type="sleep_score"
					name={t("design.names.sleep_score")}
					h={58}
					tall={72}
				/>
				<SignalLane
					type="hrv_last_night_avg"
					name={t("design.names.hrv_last_night_avg")}
					h={58}
					tall={72}
				/>
				<TrainLane h={58} tall={76} acts={acts} fitness={fitness} />
				<SignalLane
					type="sleep_respiration_avg"
					name={t("design.night.breathing")}
					h={54}
					tall={64}
				/>
				<SignalLane
					type="sleep_spo2_avg"
					name={t("design.names.sleep_spo2_avg")}
					h={54}
					tall={64}
				/>
			</Strip>
		</>
	);
}

function Over() {
	const { day, from, len } = useThread();
	return len > 1
		? t("design.night.overStretch", { stretch: stretch(from, day) })
		: t("design.night.overNight", {
				weekday: weekday(day),
				date: dayMonth(day),
			});
}

function useSlept() {
	const { day, from, len } = useThread();
	const { sleep_total_hours: s, sleep_score: score } = useSignals([
		"sleep_total_hours",
		"sleep_score",
	]);
	const b = s?.over(from, day);
	return { hours: b?.mean, s, score, day, from, len };
}

function Title() {
	const { hours, len } = useSlept();
	if (hours === undefined) return <>{t("design.night.none")}</>;
	const parts = {
		hours: hm(hours),
		time: () => <Roll value={hm(hours)} />,
	};
	return len > 1
		? t.rich("design.night.perNight", parts)
		: t.rich("design.night.asleep", parts);
}

function Said() {
	const { s, score, day, from, len } = useSlept();
	const settled = useSettled();
	const { data } = useQuery(nightOptions(settled.day));
	const night = data && settled.day === day ? nightOf(data) : null;
	if (!s) return null;
	if (len > 1) {
		const now = s.over(from, day);
		if (!now) return null;
		return (
			<p>
				{t("design.night.extremes", { low: hm(now.min), high: hm(now.max) })}{" "}
				{now.n < len && t("design.night.notRecorded", { n: len - now.n })}
			</p>
		);
	}
	const value = s.at(day);
	const u = s.usual(day);
	if (value === undefined) return <p>{t("design.night.elsewhere")}</p>;
	const mark = score?.at(day);
	const usual = u && { low: hm(u.lo), high: hm(u.hi) };
	return (
		<p>
			{night
				? t("design.night.clock", {
						start: clock(night.start),
						end: clock(night.end),
					})
				: "\u00a0"}{" "}
			{mark !== undefined && t("design.night.score", { n: Math.round(mark) })}{" "}
			{usual &&
				(value > u.hi
					? t("design.night.longer", usual)
					: value < u.lo
						? t("design.night.shorter", usual)
						: t("design.night.within", usual))}
		</p>
	);
}

function useWidth() {
	const ref = useRef<HTMLDivElement>(null);
	const [width, setWidth] = useState(0);
	useLayoutEffect(() => {
		const el = ref.current;
		if (!el) return;
		setWidth(el.clientWidth);
		const seen = new ResizeObserver(() => setWidth(el.clientWidth));
		seen.observe(el);
		return () => seen.disconnect();
	}, []);
	return [ref, width] as const;
}

/** The last night that arrived stays up, dimmed, until the next one does. */
function NightNow() {
	const { day, len } = useThread();
	const settled = useSettled();
	const { data } = useQuery({
		...nightOptions(settled.day),
		placeholderData: (before) => before,
	});
	const night = data ? nightOf(data) : null;
	const [ref, width] = useWidth();
	const stale = night !== null && night.day !== day;
	return (
		<section
			className="b-night"
			aria-label={t("design.night.label")}
			data-stale={stale || undefined}
		>
			<div ref={ref} className="b-night-plot">
				{width > 0 && night && <Hypnogram night={night} width={width} />}
				{data === null && (
					<p className="b-empty">{t("design.night.noStages")}</p>
				)}
			</div>
			<div className="b-night-side">
				{night && len > 1 && (
					<p className="b-night-which">
						{t("design.night.onlyLast", { date: tag(night.day) })}
					</p>
				)}
				{night && <Shares night={night} />}
			</div>
		</section>
	);
}

/** Every night on the same clock, so nights can be compared by eye. */
function frame(n: Night) {
	const base = n.day - 1;
	const from = Math.min(base + 21.5 / 24, n.start - 0.5 / 24);
	const to = Math.max(base + 1 + 9 / 24, n.end + 0.5 / 24);
	return { from, to };
}

function Hypnogram({ night, width }: { night: Night; width: number }) {
	const phone = width < 600;
	const row = phone ? 30 : 38;
	const label = phone ? 48 : 64;
	const heart = phone ? 54 : 66;
	const H = row * 4 + heart + 46;
	const { from, to } = frame(night);
	const x = (t: number) =>
		label + ((t - from) / (to - from)) * (width - label - (phone ? 12 : 26));
	const [at, setAt] = useState<number | null>(null);

	const bpm = night.heart.map((p) => p.bpm);
	const lo = Math.min(...bpm);
	const hi = Math.max(...bpm);
	const top = row * 4 + 22;
	const y = (v: number) => top + heart - ((v - lo) / (hi - lo || 1)) * heart;
	const line = useMemo(() => {
		// Averaged over half an hour: single samples are jagged.
		return night.heart.map((p, i, all) => {
			const near = all.slice(Math.max(0, i - 1), i + 2);
			return {
				at: p.at,
				bpm: near.reduce((n, q) => n + q.bpm, 0) / near.length,
			};
		});
	}, [night]);

	const move = (e: PointerEvent<SVGSVGElement>) => {
		const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
		const t = from + ((px - label) / (width - label - 26)) * (to - from);
		setAt(t >= night.start && t <= night.end ? t : null);
	};
	const stage = at
		? night.stages.find((s) => at >= s.start && at < s.end)
		: undefined;
	const beat = at
		? line.reduce(
				(best, p) =>
					best && Math.abs(best.at - at) < Math.abs(p.at - at) ? best : p,
				line[0],
			)
		: undefined;
	const hours: number[] = [];
	for (let t = Math.ceil(from * 24); t <= to * 24; t++)
		if (t % (phone ? 3 : 1) === 0) hours.push(t / 24);
	const lowest = line.reduce(
		(best, p) => (best && best.bpm <= p.bpm ? best : p),
		line[0],
	);

	return (
		<svg
			width={width}
			height={H}
			role="img"
			aria-label={t("design.night.chart", {
				start: clock(night.start),
				end: clock(night.end),
				heart: bpm.length ? "yes" : "no",
				low: lo,
				high: hi,
			})}
			onPointerMove={move}
			onPointerLeave={() => setAt(null)}
			className="b-hyp"
		>
			{hours.map((t) => (
				<g key={t}>
					<line x1={x(t)} x2={x(t)} y1={0} y2={H - 22} className="b-hair" />
					<text x={x(t)} y={H - 7} textAnchor="middle">
						{clock(t)}
					</text>
				</g>
			))}
			{STAGES.map((s, i) => (
				<text
					key={s}
					x={phone ? 0 : 0}
					y={i * row + row / 2 + 4}
					className="b-hyp-name"
				>
					{t(`design.night.stages.${s}`)}
				</text>
			))}
			{night.stages.map((s, i) => {
				const next = night.stages[i + 1];
				if (!next) return null;
				const a = LANE[s.stage] * row + row / 2;
				const b = LANE[next.stage] * row + row / 2;
				return (
					<rect
						key={`t${i}`}
						className="b-tie"
						x={x(s.end) - 0.75}
						y={Math.min(a, b)}
						width={1.5}
						height={Math.abs(a - b)}
					/>
				);
			})}
			{night.stages.map((s, i) => (
				<rect
					key={`s${i}`}
					className={`b-stage b-${s.stage}`}
					x={x(s.start)}
					y={LANE[s.stage] * row + 4}
					width={Math.max(2, x(s.end) - x(s.start) - 1)}
					height={row - 8}
					rx={Math.min(5, Math.max(1, (x(s.end) - x(s.start)) / 3))}
				/>
			))}
			{line.length > 1 && (
				<>
					<text x={0} y={top + 12} className="b-hyp-name">
						{t("design.night.heart")}
					</text>
					<text x={0} y={top + 29}>
						{lo}–{hi}
					</text>
					<path
						className="b-heart"
						d={`M${line.map((p) => `${x(p.at).toFixed(1)},${y(p.bpm).toFixed(1)}`).join("L")}`}
					/>
					{lowest && at === null && (
						<g>
							<circle
								cx={x(lowest.at)}
								cy={y(lowest.bpm)}
								r={4}
								className="b-heart-dot"
							/>
							<text
								x={x(lowest.at)}
								y={y(lowest.bpm) - 10}
								textAnchor="middle"
								className="b-halo"
							>
								{t("design.night.lowest", { n: Math.round(lowest.bpm) })}
							</text>
						</g>
					)}
				</>
			)}
			{at !== null && (
				<g>
					<line x1={x(at)} x2={x(at)} y1={0} y2={H - 22} className="b-cross" />
					{beat && (
						<circle cx={x(at)} cy={y(beat.bpm)} r={4} className="b-heart-dot" />
					)}
					<text
						x={x(at) + (x(at) > width - 170 ? -9 : 9)}
						y={top - 6}
						textAnchor={x(at) > width - 170 ? "end" : "start"}
						className="b-halo b-strong"
					>
						{t("design.night.moment", {
							time: clock(at),
							stage: stage?.stage ?? "none",
							heart: beat ? "yes" : "no",
							bpm: Math.round(beat?.bpm ?? 0),
						})}
					</text>
				</g>
			)}
		</svg>
	);
}

function Shares({ night }: { night: Night }) {
	const seconds = (stage: Stage) =>
		night.totals
			? night.totals[stage] / 3600
			: night.stages
					.filter((s) => s.stage === stage)
					.reduce((n, s) => n + (s.end - s.start) * 24, 0);
	const list = STAGES.map((key) => ({ key, hours: seconds(key) }));
	const most = Math.max(...list.map((s) => s.hours), 1);
	const asleep = list
		.filter((s) => s.key !== "awake")
		.reduce((n, s) => n + s.hours, 0);
	return (
		<dl className="b-shares">
			{list.map((s) => (
				<div key={s.key}>
					<dt>{t(`design.night.stages.${s.key}`)}</dt>
					<dd>
						{hm(s.hours)}
						<small>
							{s.key === "awake"
								? ""
								: t("home.percent", {
										value: formatNumber((s.hours / asleep) * 100),
									})}
						</small>
					</dd>
					<i aria-hidden>
						<b
							className={`b-${s.key}`}
							style={{ transform: `scaleX(${s.hours / most})` }}
						/>
					</i>
				</div>
			))}
		</dl>
	);
}
