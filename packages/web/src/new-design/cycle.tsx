import { useQuery } from "@tanstack/react-query";
import { type KeyboardEvent, useRef } from "react";
import { cycleOptions } from "@/api/cycle.query";
import { AddCycleDay } from "@/components/cycle-log-drawer";
import { type Cycle, type CycleView, phaseOn, useCycles } from "./cycle-data";
import { axis, box, Fit, flower, ink, line, write } from "./draw";
import { thread, usePeek, useThread } from "./engine";
import { HeartLane, ribbon, SleepLane } from "./lanes";
import { Entry, usePage } from "./page";
import { useIsFemale } from "./series";
import { SignalLane, useSaid } from "./signals";
import { Figure, Group, Lane, Strip } from "./strip";
import { dayMonth, dayMonthShort, dayOf, stretch, tag, weekday } from "./time";

export function CyclePage() {
	usePage("cycle", { wide: 48, phone: 22 });
	const female = useIsFemale();
	const view = useCycles();
	const { isError } = useQuery({ ...cycleOptions, enabled: female });
	return (
		<>
			<Entry
				over={<Over />}
				title={isError && !view ? "Cycle" : <Title view={view} />}
				margin={
					<div className="b-add">
						<AddCycleDay />
						<p>Temperature, flow, mucus and LH tests, a day at a time.</p>
					</div>
				}
			>
				{view ? (
					<Said view={view} />
				) : (
					<p role={isError ? "alert" : undefined}>
						{isError
							? "Couldn't load your cycle; try again."
							: female
								? "\u00a0"
								: ""}
					</p>
				)}
			</Entry>
			{view && (
				<Strip label="Cycle over time">
					<PhaseLane view={view} />
					<TemperatureLane view={view} />
					<SignsLane view={view} />
					<Group>On the same days</Group>
					<HeartLane h={56} tall={70} />
					<SignalLane
						type="hrv_last_night_avg"
						name="Heart rate variability"
						h={56}
						tall={70}
					/>
					<SleepLane h={64} tall={82} to="/metric/sleep" />
				</Strip>
			)}
			{view && view.cycles.length > 0 && <Side view={view} />}
			<p className="b-foot">
				Estimates from your own logs, not a contraceptive method.
			</p>
		</>
	);
}

function Over() {
	const { day, from, len } = useThread();
	return (
		<>
			Cycle, {len > 1 ? stretch(from, day) : `${weekday(day)} ${dayMonth(day)}`}
		</>
	);
}

function Title({ view }: { view: CycleView | undefined }) {
	const { day } = useThread();
	const now = phaseOn(view, day);
	if (!view) return <>{"\u00a0"}</>;
	if (!now) return <>No cycle on this day</>;
	return (
		<>
			Day {now.day}, {now.name.toLowerCase()}
		</>
	);
}

const SOURCES: Record<string, string> = {
	lh: "your LH test",
	temperature: "your temperature shift",
	heart_rate: "your resting heart rate",
	mucus: "your cervical mucus",
	hrv: "your HRV",
};

function Said({ view }: { view: CycleView }) {
	const { day, today } = useThread();
	const now = phaseOn(view, day);
	const { current } = view.raw;
	if (!now)
		return (
			<p>
				{view.cycles.length
					? `Logs begin on ${dayMonth(view.cycles[0]?.start ?? day)}. Drag the chart there to read them.`
					: "Log the first day of a period to start."}
			</p>
		);
	const c = now.cycle;
	const raw = view.raw.cycles.find((x) => dayOf(x.start) === c.start);
	const window = raw?.ovulationWindow;
	const give = window ? (dayOf(window.end) - dayOf(window.start)) / 2 : 0;
	const next = view.next ?? c.end;
	const left = next - today;
	const agreeing = (raw?.agreeing ?? []).map((a) => SOURCES[a] ?? a);
	const unsure =
		raw?.ovulationSource === "heart_rate" && !raw.agreeing.includes("hrv");
	return (
		<p>
			{c.current && current ? (
				<>
					Next period expected <strong>{tag(next)}</strong>,{" "}
					{left > 1
						? `in ${left} days`
						: left === 1
							? "tomorrow"
							: left === 0
								? "today"
								: `${-left} ${left === -1 ? "day" : "days"} late`}
					.{" "}
				</>
			) : (
				`A cycle of ${c.length ?? c.end - c.start} days, from ${dayMonthShort(c.start)}. `
			)}
			{c.ovulation !== null && (
				<>
					Ovulation {c.confirmed ? "on" : "expected"}{" "}
					<strong>{tag(c.ovulation)}</strong>
					{give > 0 && ` (± ${give} ${give === 1 ? "day" : "days"})`}
					{raw?.ovulationSource
						? `, from ${SOURCES[raw.ovulationSource]}${agreeing.length ? `, confirmed by ${agreeing.join(" and ")}` : " alone"}${unsure ? "; HRV doesn't back it up, so less sure" : ""}. `
						: ". "}
				</>
			)}
			{c.fertile &&
				`Fertile window ${dayMonthShort(c.fertile[0])} to ${dayMonthShort(c.fertile[1])}. `}
			{view.averageLength &&
				`Your average cycle is ${view.averageLength} days.`}
		</p>
	);
}

function PhaseLane({ view }: { view: CycleView }) {
	const { day } = usePeek();
	const now = phaseOn(view, day);
	const flow = view.days.get(day)?.flow;
	return (
		<Lane
			name="Period, fertile window, ovulation"
			h={64}
			tall={86}
			draw={(g, v, high) => ribbon(g, v, view, high - 48, high - 10)}
			figure={
				<Figure
					value={now ? `Day ${now.day}` : null}
					note={
						now
							? `${now.name}${flow && flow !== "none" ? `, ${flow} flow` : ""}`
							: "No cycle here"
					}
				/>
			}
		/>
	);
}

/** Waking temperature, over the cover line it has to stay above. */
function TemperatureLane({ view }: { view: CycleView }) {
	const fit = useRef(new Fit());
	const two = (n: number) => n.toFixed(2);
	const said = useSaid(view.temperature, two);
	const { day, len } = usePeek();
	const cover = phaseOn(view, day)?.cycle.coverline ?? null;
	const value = view.temperature.at(day);
	return (
		<Lane
			name="Waking temperature"
			h={150}
			tall={210}
			className="b-lane-hero"
			draw={(g, v, high) => {
				const c = ink();
				const bottom = high - 14;
				for (const cy of view.cycles) {
					if (!cy.fertile) continue;
					const x = v.x(cy.fertile[0]);
					const w = (cy.fertile[1] + 1 - cy.fertile[0]) * v.ppd;
					if (x > v.W || x + w < 0) continue;
					g.fillStyle = c.skypale;
					g.globalAlpha = 0.5;
					g.fillRect(x, 0, w, high);
					g.globalAlpha = 1;
					if (v.ppd > 14 && w > 90)
						write(g, "Fertile window", x + 8, high - 14, {
							color: c.sky,
							size: 12,
							halo: null,
						});
				}
				for (const [d, log] of view.days) {
					if (
						log.flow !== "light" &&
						log.flow !== "medium" &&
						log.flow !== "heavy"
					)
						continue;
					const x = v.x(d);
					if (x < -40 || x > v.W + 40) continue;
					g.fillStyle = c.berry;
					g.globalAlpha = 0.13;
					g.fillRect(x, 0, v.ppd, high);
					g.globalAlpha = 1;
				}
				const y = line(g, v, view.temperature, {
					color: c.ink,
					fit: fit.current,
					least: 0.7,
					top: 38,
					bottom,
					bridge: 4,
					weight: 2,
					ticks: 4,
				});
				axis(g, v, fit.current, y, two, { rules: true });
				for (const cy of view.cycles) {
					if (cy.coverline !== null) {
						const a = v.x(cy.start);
						const b = v.x(cy.end);
						if (b < 0 || a > v.W) continue;
						g.strokeStyle = c.soft;
						g.lineWidth = 1.25;
						g.setLineDash([5, 5]);
						g.beginPath();
						g.moveTo(a, y(cy.coverline));
						g.lineTo(b - 6, y(cy.coverline));
						g.stroke();
						g.setLineDash([]);
						if (v.ppd > 12 && a > -40)
							write(
								g,
								`Cover line ${two(cy.coverline)}`,
								Math.max(a, 0) + 8,
								y(cy.coverline) - 10,
								{
									size: 12,
								},
							);
					}
					if (cy.ovulation !== null && v.ppd > 5) {
						const t = view.temperature.at(cy.ovulation);
						const x = v.x(cy.ovulation + 0.5);
						flower(g, x, t === undefined ? 30 : y(t), 9, c.petal, 0, c.ink);
					}
				}
			}}
			figure={
				<Figure
					big
					value={said.value}
					unit="°C"
					note={
						len === 1 && value !== undefined && cover !== null
							? value > cover
								? `${two(value - cover)} above the cover line`
								: value < cover
									? `${two(cover - value)} below the cover line`
									: "On the cover line"
							: len > 1
								? said.note
								: said.value
									? "No cover line yet"
									: said.note
					}
				/>
			}
		/>
	);
}

const MUCUS = ["dry", "sticky", "creamy", "watery", "eggwhite"] as const;

/** Mucus as a drop that fills from dry to egg white, and LH tests as marks. */
function SignsLane({ view }: { view: CycleView }) {
	const { day } = usePeek();
	const log = view.days.get(day);
	return (
		<Lane
			name="Mucus and LH tests"
			h={62}
			tall={80}
			draw={(g, v, high) => {
				const c = ink();
				const low = high - 12;
				const room = high - 42;
				for (const [d, l] of view.days) {
					const x = v.x(d + 0.5);
					if (x < -30 || x > v.W + 30) continue;
					if (l.mucus) {
						const k = (MUCUS.indexOf(l.mucus) + 1) / MUCUS.length;
						const w = Math.max(1.5, Math.min(12, v.ppd * 0.5));
						g.globalAlpha = 0.35 + 0.65 * k;
						box(g, x - w / 2, low - room * k, w, room * k, w / 2);
						g.fillStyle = c.sky;
						g.fill();
						g.globalAlpha = 1;
					}
					if (l.lhTest && v.ppd > 4) {
						const y = low - room - 13;
						const r = Math.min(5, v.ppd / 4);
						g.beginPath();
						g.arc(x, y, r, 0, Math.PI * 2);
						g.lineWidth = 1.5;
						g.strokeStyle = c.plum;
						g.stroke();
						if (l.lhTest === "positive") {
							g.fillStyle = c.plum;
							g.fill();
							if (v.ppd > 14)
								write(g, "LH", x + 9, y, { color: c.plum, weight: 600 });
						}
					}
				}
			}}
			figure={
				<p className="b-note b-note-solo">
					<strong>
						{log?.mucus
							? log.mucus === "eggwhite"
								? "Egg white"
								: log.mucus.charAt(0).toUpperCase() + log.mucus.slice(1)
							: "No mucus logged"}
					</strong>
					<br />
					{log?.lhTest ? `LH test ${log.lhTest}` : "No LH test"}
				</p>
			}
		/>
	);
}

/** Cycles laid under one another from their first day; each picks itself as
 *  the stretch. */
function Side({ view }: { view: CycleView }) {
	const { day, from, len } = useThread();
	const cycles = view.cycles.slice(-12).toReversed();
	const most = Math.max(...cycles.map((c) => c.end - c.start), 28);
	const now = phaseOn(view, day);
	const at = (n: number) => `${(n / most) * 100}%`;
	const pick = (c: Cycle) => {
		if (c.current) thread.pick(c.start, thread.today);
		else thread.pick(c.start, c.end - 1);
		window.scrollTo({ top: 0, behavior: "smooth" });
	};
	return (
		<section className="b-list-page">
			<div className="b-list-top">
				<h2>Side by side</h2>
				<p>From the first day of each. Pick one to read it above.</p>
			</div>
			<ul className="b-sides">
				{cycles.map((c) => {
					const on = c.start === from && len > 1;
					return (
						<li key={c.start}>
							<button
								type="button"
								aria-pressed={on}
								onClick={() => pick(c)}
								onKeyDown={(e: KeyboardEvent) => e.stopPropagation()}
							>
								<span className="b-side-name">{dayMonthShort(c.start)}</span>
								<span className="b-side-bar">
									<i
										className="b-side-line"
										style={{ width: at(c.end - c.start) }}
										data-open={c.current || undefined}
									/>
									<i
										className="b-side-period"
										style={{ width: at(c.period) }}
									/>
									{c.fertile && (
										<i
											className="b-side-fertile"
											style={{
												left: at(c.fertile[0] - c.start),
												width: at(c.fertile[1] + 1 - c.fertile[0]),
											}}
										/>
									)}
									{c.ovulation !== null && (
										<svg
											viewBox="-32 -32 64 64"
											style={{ left: at(c.ovulation - c.start + 0.5) }}
											aria-hidden="true"
										>
											{Array.from({ length: 8 }, (_, i) => (
												<ellipse
													key={i}
													cy={-17}
													rx={7.5}
													ry={13}
													transform={`rotate(${i * 45})`}
												/>
											))}
											<circle r={8.5} />
										</svg>
									)}
									{now?.cycle === c && (
										<i
											className="b-side-now"
											style={{ left: at(now.day - 0.5) }}
										/>
									)}
								</span>
								<span className="b-side-said">
									<b>
										{c.current
											? `Day ${thread.today - c.start + 1}`
											: `${c.length} days`}
									</b>
									<small>
										{c.ovulation === null
											? "ovulation not found"
											: `ovulation day ${c.ovulation - c.start + 1}${c.confirmed ? "" : ", expected"}`}
									</small>
								</span>
							</button>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
