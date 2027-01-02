import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { Fragment, type ReactNode, useSyncExternalStore } from "react";
import { documentsOptions } from "@/api/documents.query";
import { markersOptions } from "@/api/labs.query";
import { meOptions } from "@/api/me.query";
import { Flower } from "@/components/flower";
import { BloodTestPrompt } from "@/components/home/blood-test-prompt";
import { useHomeData } from "@/components/home/use-home";
import { SyncNotice } from "@/components/sync-notice";
import { tag as language, t } from "@/i18n";
import { greeting } from "@/lib/greeting";
import { flagWords } from "@/lib/home";
import { formatSportDistance } from "@/lib/sports";
import { phaseOn, useCycles } from "./cycle-data";
import { useSettled, useThread } from "./engine";
import { nightOf, nightOptions } from "./hours";
import {
	CycleLane,
	HeartLane,
	MarksLane,
	SleepLane,
	TrainLane,
	useMarks,
} from "./lanes";
import { agoWords, DateTitle, Entry, usePage } from "./page";
import {
	type Act,
	actsIn,
	type Series,
	useActs,
	useFitness,
	useSignals,
	useTypes,
} from "./series";
import { SignalLane } from "./signals";
import { Strip } from "./strip";
import { clock, hm, tag } from "./time";

export function HomePage() {
	usePage("home", { wide: 30, phone: 13 });
	const { types, isPending, isError } = useTypes();
	const { first } = useThread();
	const { acts, isPending: loading } = useActs();
	const documents = useQuery(documentsOptions({}));
	const markers = useQuery(markersOptions);
	const fitness = useFitness(first);
	const cycles = useCycles();
	const up = useRoom();

	// Known to be nothing: not still loading, and not failed.
	const nothing =
		!isPending &&
		!isError &&
		!loading &&
		types.length === 0 &&
		acts.length === 0 &&
		documents.data?.length === 0 &&
		markers.data?.length === 0 &&
		!cycles?.cycles.length;
	if (nothing)
		return (
			<Entry title={t("design.home.emptyTitle")} margin={<Margin />}>
				<Flower className="mb-4 size-14 text-primary" />
				<p>
					{t.rich("design.home.empty", {
						settings: (words) => (
							<Link to="/settings/integrations">{words}</Link>
						),
						documents: (words) => <Link to="/records">{words}</Link>,
					})}
				</p>
			</Entry>
		);

	return (
		<>
			<Entry
				className="b-entry-home"
				over={<Over />}
				title={<DateTitle />}
				margin={<Margin />}
			>
				<Sentence acts={acts} />
			</Entry>
			<Strip label={t("design.home.strip")} className="b-fill">
				<SleepLane h={70} tall={up(92)} to="/metric/sleep" />
				<HeartLane h={58} tall={up(74)} />
				<SignalLane
					type="hrv_last_night_avg"
					name={t("design.names.hrv_last_night_avg")}
					h={58}
					tall={up(74)}
				/>
				<TrainLane h={62} tall={up(82)} acts={acts} fitness={fitness} />
				{cycles && <CycleLane h={50} tall={up(58)} view={cycles} to="/cycle" />}
				<SignalLane
					type="weight"
					name={t("design.names.weight")}
					h={54}
					tall={up(62)}
				/>
				<MarksLane h={38} tall={up(52)} />
			</Strip>
		</>
	);
}

/** The window's height, except that a phone's address bar sliding away while
 *  you scroll is not a new window: there only a new width counts. */
const seenRoom = { w: 0, h: 0 };
function roomNow() {
	const w = window.innerWidth;
	const touch = window.matchMedia("(pointer: coarse)").matches;
	if (!touch || w !== seenRoom.w) {
		seenRoom.w = w;
		seenRoom.h = window.innerHeight;
	}
	return seenRoom.h;
}

/** Lanes grow into a tall window, so the day fills the page it's given. */
function useRoom() {
	const h = useSyncExternalStore((changed) => {
		window.addEventListener("resize", changed);
		return () => window.removeEventListener("resize", changed);
	}, roomNow);
	const k = Math.min(1.7, Math.max(1, (h - 390) / 505));
	return (n: number) => Math.round(n * k);
}

function Over() {
	const { day, len, today } = useThread();
	const { data: me } = useQuery(meOptions);
	if (len > 1) return <>{t("common.days", { n: len })}</>;
	if (day === today) return <>{greeting(me?.name, new Date().getHours())}</>;
	return <>{agoWords(day, today)}</>;
}

/* The day written out. */

function did(a: Act): ReactNode {
	const far = a.km > 0 ? formatSportDistance(a.kind, a.km * 1000) : null;
	return (
		<Link to="/exercise/$activityId" params={{ activityId: a.id }}>
			{t(`design.home.did.${a.kind}`, { amount: far ?? hm(a.hours) })}
		</Link>
	);
}

/** "a, b and c", as the language joins them, with each part as it is. */
const joined = (parts: ReactNode[]) =>
	new Intl.ListFormat(language())
		.formatToParts(parts.map((_, i) => String(i)))
		.map((p, i) => (
			<Fragment key={i}>
				{p.type === "element" ? parts[Number(p.value)] : p.value}
			</Fragment>
		));

/** Which of these sat outside its usual range. */
export function unusual<K extends string>(
	day: number,
	list: [K, Series | null | undefined][],
) {
	const above: K[] = [];
	const below: K[] = [];
	for (const [name, s] of list) {
		const v = s?.at(day);
		const u = s?.usual(day);
		if (v === undefined || !u) continue;
		if (v > u.hi) above.push(name);
		if (v < u.lo) below.push(name);
	}
	return { above, below };
}

type Signal = "sleep" | "restingHeartRate" | "hrv";
/** As a sentence opens with them: "Sleep and HRV". */
const signalWords = (signals: Signal[]) =>
	new Intl.ListFormat(language()).format(
		signals.map((s, i) =>
			i === 0
				? t(`design.home.signals.${s}`)
				: t(`design.home.signalsInline.${s}`),
		),
	);

function Sentence({ acts }: { acts: Act[] }) {
	const { day, from, len, today } = useThread();
	const settled = useSettled();
	const cycles = useCycles();
	const marks = useMarks();
	const got = useSignals([
		"sleep_total_hours",
		"resting_heart_rate",
		"hrv_last_night_avg",
		"weight",
	]);
	const { data } = useQuery({
		...nightOptions(settled.day),
		enabled: got.sleep_total_hours !== null,
	});
	const night = data && settled.day === day ? nightOf(data) : null;
	const mine = actsIn(acts, from, day);

	if (len > 1) {
		const slept = got.sleep_total_hours?.over(from, day);
		const before = got.sleep_total_hours?.over(from - len, from - 1);
		const hours = mine.reduce((n, a) => n + a.hours, 0);
		const earlier = actsIn(acts, from - len, from - 1);
		const gap = slept && before ? slept.mean - before.mean : 0;
		return (
			<p>
				{slept &&
					t.rich("design.home.sleptStretch", {
						hours: hm(slept.mean),
						change: !before
							? "none"
							: Math.abs(gap) < 1 / 30
								? "same"
								: gap > 0
									? "more"
									: "less",
						gap: hm(Math.abs(gap)),
						n: len,
						sleep: sleepLink,
					})}{" "}
				{mine.length > 0
					? t.rich("design.home.trainedStretch", {
							n: mine.length,
							hours: hm(hours),
							before: earlier.length,
							sport: (words) => <Link to="/exercise">{words}</Link>,
						})
					: acts.length > 0 && t("design.home.notTrained")}
			</p>
		);
	}

	const slept = got.sleep_total_hours?.at(day);
	const phase = phaseOn(cycles, day);
	const paper = marks.find((m) => m.day === day);
	const { above, below } = unusual(day, [
		["sleep", got.sleep_total_hours],
		["restingHeartRate", got.resting_heart_rate],
		["hrv", got.hrv_last_night_avg],
	]);
	const known = got.resting_heart_rate?.at(day) !== undefined;
	const trained = mine.length > 0 ? "yes" : "no";
	const things = () => joined(mine.map(did));
	return (
		<p>
			{slept !== undefined
				? t.rich("design.home.slept", {
						hours: hm(slept),
						clock: night ? "yes" : "no",
						start: night ? clock(night.start) : "",
						end: night ? clock(night.end) : "",
						trained,
						sleep: sleepLink,
						did: things,
					})
				: got.sleep_total_hours !== null
					? t.rich("design.home.noNight", { trained, did: things })
					: mine.length > 0 &&
						t.rich("design.home.trained", { did: things })}{" "}
			{above.length > 0 &&
				t("design.home.above", { signals: signalWords(above) })}{" "}
			{below.length > 0 &&
				t("design.home.below", { signals: signalWords(below) })}{" "}
			{known && above.length + below.length === 0 && t("design.home.within")}{" "}
			{phase &&
				(phase.cycle.current && day === today
					? t.rich("design.home.cycleNext", {
							n: phase.day,
							date: tag(cycles?.next ?? phase.cycle.end),
							cycle: cycleLink,
						})
					: t.rich("design.home.cyclePhase", {
							n: phase.day,
							phase: t(`lanes.phasesInline.${phase.phase}`),
							cycle: cycleLink,
						}))}{" "}
			{paper && (
				<Link to="/records/$documentId" params={{ documentId: paper.id }}>
					{paper.title}
				</Link>
			)}
			{paper && "."}
		</p>
	);
}
const sleepLink = (words: ReactNode) => (
	<Link to="/metric/$metric" params={{ metric: "sleep" }}>
		{words}
	</Link>
);
const cycleLink = (words: ReactNode) => <Link to="/cycle">{words}</Link>;

/** Notes in the margin: only what is waiting for you. */
function Margin() {
	const d = useHomeData();
	const waiting = d.documents.filter(
		(doc) => doc.status === "needs-review" && doc.pendingCount > 0,
	);
	return (
		<>
			<SyncNotice />
			{d.flags.map((f) => (
				<p key={f.kind} className="b-margin-note">
					<strong>{flagWords(f.kind).label}</strong>
					{flagWords(f.kind).advice}
				</p>
			))}
			{waiting.map((doc) => (
				<Link
					key={doc.id}
					to="/records/$documentId"
					params={{ documentId: doc.id }}
					className="b-margin-note"
				>
					<strong>
						{t("design.home.toCheck", { n: doc.pendingCount })}
						<ArrowUpRight aria-hidden />
					</strong>
					{doc.title}
				</Link>
			))}
			<BloodTestPrompt d={d} />
		</>
	);
}
