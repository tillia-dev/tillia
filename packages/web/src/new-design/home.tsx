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
			<Entry title="Nothing on the thread yet" margin={<Margin />}>
				<Flower className="mb-4 size-14 text-primary" />
				<p>
					Connect Garmin or Withings in{" "}
					<Link to="/settings/integrations">Settings</Link>, or add a lab report
					under <Link to="/records">Documents</Link>. Each day will appear here
					as it's measured.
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
			<Strip label="Your days" className="b-fill">
				<SleepLane h={70} tall={up(92)} to="/metric/sleep" />
				<HeartLane h={58} tall={up(74)} />
				<SignalLane
					type="hrv_last_night_avg"
					name="Heart rate variability"
					h={58}
					tall={up(74)}
				/>
				<TrainLane h={62} tall={up(82)} acts={acts} fitness={fitness} />
				{cycles && <CycleLane h={50} tall={up(58)} view={cycles} to="/cycle" />}
				<SignalLane type="weight" name="Weight" h={54} tall={up(62)} />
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
	if (len > 1) return <>{len} days</>;
	if (day === today) return <>{greeting(me?.name, new Date().getHours())}</>;
	return <>{agoWords(day, today)}</>;
}

/* The day written out. */

const VERBS: Record<Act["kind"], string> = {
	running: "ran",
	trail_running: "ran trails for",
	cycling: "rode",
	swimming: "swam",
	strength_training: "lifted for",
	walking: "walked",
	other: "trained for",
};

function did(a: Act): ReactNode {
	const far = a.km > 0 ? formatSportDistance(a.kind, a.km * 1000) : null;
	return (
		<Link to="/exercise/$activityId" params={{ activityId: a.id }}>
			{VERBS[a.kind]} {far ?? hm(a.hours)}
		</Link>
	);
}

const joined = (parts: ReactNode[]) =>
	parts.map((p, i) => (
		<Fragment key={i}>
			{i > 0 && (i === parts.length - 1 ? " and " : ", ")}
			{p}
		</Fragment>
	));

/** Which of these sat outside its usual range, in words. */
export function unusual(
	day: number,
	list: [string, Series | null | undefined][],
) {
	const above: string[] = [];
	const below: string[] = [];
	for (const [name, s] of list) {
		const v = s?.at(day);
		const u = s?.usual(day);
		if (v === undefined || !u) continue;
		if (v > u.hi) above.push(name);
		if (v < u.lo) below.push(name);
	}
	return { above, below };
}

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
		return (
			<p>
				{slept && (
					<>
						You slept{" "}
						<Link to="/metric/$metric" params={{ metric: "sleep" }}>
							{hm(slept.mean)} a night
						</Link>
						{before &&
							(Math.abs(slept.mean - before.mean) < 1 / 30
								? ", the same as in"
								: `, ${hm(Math.abs(slept.mean - before.mean))} ${slept.mean > before.mean ? "more" : "less"} than in`)}
						{before && ` the ${len} days before. `}
					</>
				)}
				{mine.length > 0 ? (
					<>
						You trained{" "}
						<Link to="/exercise">
							{mine.length} {mine.length === 1 ? "time" : "times"}, {hm(hours)}{" "}
							in all
						</Link>
						, against {earlier.length}{" "}
						{earlier.length === 1 ? "session" : "sessions"} before that.
					</>
				) : (
					acts.length > 0 && "You didn't train."
				)}
			</p>
		);
	}

	const slept = got.sleep_total_hours?.at(day);
	const phase = phaseOn(cycles, day);
	const paper = marks.find((m) => m.day === day);
	const { above, below } = unusual(day, [
		["sleep", got.sleep_total_hours],
		["resting heart rate", got.resting_heart_rate],
		["HRV", got.hrv_last_night_avg],
	]);
	const known = got.resting_heart_rate?.at(day) !== undefined;
	return (
		<p>
			{slept !== undefined ? (
				<>
					You slept{" "}
					<Link to="/metric/$metric" params={{ metric: "sleep" }}>
						{hm(slept)}
					</Link>
					{night ? `, ${clock(night.start)} to ${clock(night.end)}` : ""}
				</>
			) : (
				got.sleep_total_hours !== null && "No night recorded"
			)}
			{slept === undefined && got.sleep_total_hours === null ? (
				mine.length > 0 && <>You {joined(mine.map(did))}. </>
			) : mine.length > 0 ? (
				<> and {joined(mine.map(did))}. </>
			) : (
				". "
			)}
			{above.length > 0 && (
				<>{cap(above.join(" and "))} above your usual range. </>
			)}
			{below.length > 0 && (
				<>{cap(below.join(" and "))} below your usual range. </>
			)}
			{known &&
				above.length + below.length === 0 &&
				"Sleep and heart within your usual range. "}
			{phase && (
				<>
					<Link to="/cycle">Day {phase.day} of your cycle</Link>
					{phase.cycle.current && day === today
						? `, next period expected ${tag(cycles?.next ?? phase.cycle.end)}. `
						: `, ${phase.name.toLowerCase()}. `}
				</>
			)}
			{paper && (
				<Link to="/records/$documentId" params={{ documentId: paper.id }}>
					{paper.title}
				</Link>
			)}
			{paper && "."}
		</p>
	);
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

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
						{doc.pendingCount} results to check
						<ArrowUpRight aria-hidden />
					</strong>
					{doc.title}
				</Link>
			))}
			<BloodTestPrompt d={d} />
		</>
	);
}
