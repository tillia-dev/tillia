import { useQuery } from "@tanstack/react-query";
import { type KeyboardEvent, type ReactNode, useRef } from "react";
import { cycleOptions } from "@/api/cycle.query";
import { AddCycleDay } from "@/components/cycle-log-drawer";
import { tag as languageTag, t } from "@/i18n";
import { formatNumber } from "@/i18n/format";
import { type Cycle, type CycleView, phaseOn, useCycles } from "./cycle-data";
import { axis, box, Fit, flower, ink, line, measure, write } from "./draw";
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
				title={isError && !view ? t("lanes.cycle.name") : <Title view={view} />}
				margin={
					<div className="b-add">
						<AddCycleDay />
						<p>{t("lanes.cycle.logHint")}</p>
					</div>
				}
			>
				{view ? (
					<Said view={view} />
				) : (
					<p role={isError ? "alert" : undefined}>
						{isError ? t("lanes.cycle.loadError") : female ? "\u00a0" : ""}
					</p>
				)}
			</Entry>
			{view && (
				<Strip label={t("lanes.cycle.overTime")}>
					<PhaseLane view={view} />
					<TemperatureLane view={view} />
					<SignsLane view={view} />
					<Group>{t("lanes.cycle.sameDays")}</Group>
					<HeartLane h={56} tall={70} />
					<SignalLane
						type="hrv_last_night_avg"
						name={t("lanes.hrv")}
						h={56}
						tall={70}
					/>
					<SleepLane h={64} tall={82} to="/metric/sleep" />
				</Strip>
			)}
			{view && view.cycles.length > 0 && <Side view={view} />}
			<p className="b-foot">{t("lanes.cycle.estimates")}</p>
		</>
	);
}

function Over() {
	const { day, from, len } = useThread();
	return len > 1
		? t("lanes.cycle.overStretch", { stretch: stretch(from, day) })
		: t("lanes.cycle.overDay", {
				weekday: weekday(day),
				date: dayMonth(day),
			});
}

function Title({ view }: { view: CycleView | undefined }) {
	const { day } = useThread();
	const now = phaseOn(view, day);
	if (!view) return <>{"\u00a0"}</>;
	if (!now) return t("lanes.cycle.noneOnDay");
	return t("lanes.cycle.dayPhase", {
		n: now.day,
		phase: t(`lanes.phasesInline.${now.phase}`),
	});
}

const SOURCES = {
	lh: "lh",
	temperature: "temperature",
	heart_rate: "heartRate",
	mucus: "mucus",
	hrv: "hrv",
} as const;
/** What an ovulation date was read from: "your LH test". */
const sourceName = (source: string) =>
	source in SOURCES
		? t(`lanes.cycle.sources.${SOURCES[source as keyof typeof SOURCES]}`)
		: source;

function Said({ view }: { view: CycleView }) {
	const { day, today } = useThread();
	const now = phaseOn(view, day);
	const { current } = view.raw;
	if (!now)
		return (
			<p>
				{view.cycles.length
					? t("lanes.cycle.logsBegin", {
							date: dayMonth(view.cycles[0]?.start ?? day),
						})
					: t("lanes.cycle.logFirst")}
			</p>
		);
	const c = now.cycle;
	const raw = view.raw.cycles.find((x) => dayOf(x.start) === c.start);
	const window = raw?.ovulationWindow;
	const give = window ? (dayOf(window.end) - dayOf(window.start)) / 2 : 0;
	const next = view.next ?? c.end;
	const left = next - today;
	const agreeing = (raw?.agreeing ?? []).map(sourceName);
	const unsure =
		raw?.ovulationSource === "heart_rate" && !raw.agreeing.includes("hrv");
	const b = (chunks: ReactNode) => <strong>{chunks}</strong>;
	return (
		<p>
			{c.current && current
				? t.rich("lanes.cycle.nextPeriod", {
						date: tag(next),
						when:
							left < 0
								? "late"
								: left === 0
									? "today"
									: left === 1
										? "tomorrow"
										: "later",
						n: Math.abs(left),
						b,
					})
				: t("lanes.cycle.pastCycle", {
						n: c.length ?? c.end - c.start,
						date: dayMonthShort(c.start),
					})}{" "}
			{c.ovulation !== null && (
				<>
					{t.rich("lanes.cycle.ovulation", {
						confirmed: c.confirmed ? "yes" : "no",
						date: tag(c.ovulation),
						give,
						basis: !raw?.ovulationSource
							? "none"
							: agreeing.length
								? "confirmed"
								: "alone",
						source: raw?.ovulationSource ? sourceName(raw.ovulationSource) : "",
						others: new Intl.ListFormat(languageTag(), {
							type: "conjunction",
						}).format(agreeing),
						unsure: unsure ? "yes" : "no",
						b,
					})}{" "}
				</>
			)}
			{c.fertile && (
				<>
					{t("lanes.cycle.fertileWindow", {
						start: dayMonthShort(c.fertile[0]),
						end: dayMonthShort(c.fertile[1]),
					})}{" "}
				</>
			)}
			{view.averageLength &&
				t("lanes.cycle.averageLength", { n: view.averageLength })}
		</p>
	);
}

function PhaseLane({ view }: { view: CycleView }) {
	const { day } = usePeek();
	const now = phaseOn(view, day);
	const flow = view.days.get(day)?.flow;
	return (
		<Lane
			name={t("lanes.cycle.phaseLane")}
			h={64}
			tall={86}
			draw={(g, v, high) => ribbon(g, v, view, high - 48, high - 10)}
			figure={
				<Figure
					value={now ? t("lanes.cycle.day", { n: now.day }) : null}
					note={
						now
							? flow && flow !== "none"
								? t("lanes.cycle.phaseFlow", { phase: now.name, flow })
								: now.name
							: t("lanes.cycle.noneHere")
					}
				/>
			}
		/>
	);
}

/** Waking temperature, over the cover line it has to stay above. */
function TemperatureLane({ view }: { view: CycleView }) {
	const fit = useRef(new Fit());
	const two = (n: number) => formatNumber(n, 2);
	const said = useSaid(view.temperature, two);
	const { day, len } = usePeek();
	const cover = phaseOn(view, day)?.cycle.coverline ?? null;
	const value = view.temperature.at(day);
	return (
		<Lane
			name={t("lanes.cycle.wakingTemperature")}
			h={150}
			tall={210}
			className="b-lane-hero"
			draw={(g, v, high) => {
				const c = ink();
				const bottom = high - 14;
				const fertile = t("lanes.phases.fertile");
				for (const cy of view.cycles) {
					if (!cy.fertile) continue;
					const x = v.x(cy.fertile[0]);
					const w = (cy.fertile[1] + 1 - cy.fertile[0]) * v.ppd;
					if (x > v.W || x + w < 0) continue;
					g.fillStyle = c.skypale;
					g.globalAlpha = 0.5;
					g.fillRect(x, 0, w, high);
					g.globalAlpha = 1;
					if (v.ppd > 14 && w > measure(g, fertile, 12) + 10)
						write(g, fertile, x + 8, high - 14, {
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
								t("lanes.cycle.coverLine", { value: two(cy.coverline) }),
								Math.max(a, 0) + 8,
								y(cy.coverline) - 10,
								{
									size: 12,
								},
							);
					}
					if (cy.ovulation !== null && v.ppd > 5) {
						const reading = view.temperature.at(cy.ovulation);
						const x = v.x(cy.ovulation + 0.5);
						flower(
							g,
							x,
							reading === undefined ? 30 : y(reading),
							9,
							c.petal,
							0,
							c.ink,
						);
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
								? t("lanes.cycle.aboveCoverLine", { gap: two(value - cover) })
								: value < cover
									? t("lanes.cycle.belowCoverLine", { gap: two(cover - value) })
									: t("lanes.cycle.onCoverLine")
							: len > 1
								? said.note
								: said.value
									? t("lanes.cycle.noCoverLine")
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
			name={t("lanes.cycle.signsLane")}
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
								write(g, t("lanes.cycle.lh"), x + 9, y, {
									color: c.plum,
									weight: 600,
								});
						}
					}
				}
			}}
			figure={
				<p className="b-note b-note-solo">
					<strong>
						{log?.mucus
							? t(`lanes.cycle.mucus.${log.mucus}`)
							: t("lanes.cycle.noMucus")}
					</strong>
					<br />
					{log?.lhTest
						? t("lanes.cycle.lhTest", { result: log.lhTest })
						: t("lanes.cycle.noLhTest")}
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
				<h2>{t("lanes.cycle.sideBySide")}</h2>
				<p>{t("lanes.cycle.sideBySideHint")}</p>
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
											? t("lanes.cycle.day", { n: thread.today - c.start + 1 })
											: t("common.days", { n: c.length ?? c.end - c.start })}
									</b>
									<small>
										{c.ovulation === null
											? t("lanes.cycle.ovulationNotFound")
											: t(
													c.confirmed
														? "lanes.cycle.ovulationDay"
														: "lanes.cycle.ovulationDayExpected",
													{ n: c.ovulation - c.start + 1 },
												)}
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
