// PROTOTYPE: throwaway. Question: how does a background import show its
// progress in the dashboard's top bar? Four variants (A pill, B ring, C text
// and bar, D popover) over simulated jobs: queued, importing, done, failed,
// two at once. The bottom bar switches variant and state. Delete this file
// once the indicator is built for real.
import { createFileRoute, Link } from "@tanstack/react-router";
import {
	AlertCircle,
	Check,
	Home,
	LayoutGrid,
	Loader2,
	User,
} from "lucide-react";
import { useEffect, useState } from "react";
import { AppShell, PageHeader, type ShellLink } from "@/components/app-shell";
import { BrandMark } from "@/components/brand-mark";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/prototype/import-progress")({
	component: Prototype,
});

type Job = {
	id: string;
	vendor: "Garmin" | "Withings";
	status: "queued" | "running" | "done" | "failed";
	startDate: string;
	/** The last day imported, YYYY-MM-DD; null before the first. */
	cursor: string | null;
	error?: string;
};

const DAY = 86_400_000;
const TODAY = "2026-12-19";
const days = (a: string, b: string) =>
	Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const addDays = (d: string, n: number) =>
	new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const pct = (j: Job) =>
	j.status === "done"
		? 100
		: j.cursor
			? Math.min(
					99,
					Math.round(
						(days(j.startDate, j.cursor) / days(j.startDate, TODAY)) * 100,
					),
				)
			: 0;
const monthYear = (d: string) =>
	new Date(`${d}T00:00`).toLocaleDateString("en-GB", {
		month: "short",
		year: "numeric",
	});

type Scenario = "queued" | "importing" | "done" | "failed" | "two";
const SCENARIOS: Scenario[] = ["queued", "importing", "done", "failed", "two"];

function scenarioJobs(s: Scenario): Job[] {
	const garmin: Job = {
		id: "g",
		vendor: "Garmin",
		status: "running",
		startDate: "2021-11-26",
		cursor: "2022-06-22",
	};
	if (s === "queued") return [{ ...garmin, status: "queued", cursor: null }];
	if (s === "importing") return [garmin];
	if (s === "done") return [{ ...garmin, status: "done", cursor: TODAY }];
	if (s === "failed")
		return [
			{
				...garmin,
				status: "failed",
				error: "Garmin refused the sign-in",
			},
		];
	return [
		garmin,
		{
			id: "w",
			vendor: "Withings",
			status: "queued",
			startDate: "2025-12-19",
			cursor: null,
		},
	];
}

/** The simulated worker: a few days a tick, like the real Garmin fetch. */
function useSimulatedJobs(s: Scenario) {
	const [jobs, setJobs] = useState(() => scenarioJobs(s));
	useEffect(() => {
		const t = setInterval(() => {
			setJobs((js): Job[] => {
				let promoted = false;
				return js
					.map((j) => {
						if (j.status !== "running") return j;
						const cursor = addDays(j.cursor ?? j.startDate, 12);
						if (cursor >= TODAY) {
							promoted = true;
							return { ...j, status: "done" as const, cursor: TODAY };
						}
						return { ...j, cursor };
					})
					.map((j) => {
						if (!promoted || j.status !== "queued") return j;
						promoted = false;
						return { ...j, status: "running" as const };
					});
			});
		}, 400);
		return () => clearInterval(t);
	}, []);
	return jobs;
}

/** Done jobs show for a few seconds, then go: the indicator is for work in progress. */
function useVisible(jobs: Job[]) {
	const [hidden, setHidden] = useState<string[]>([]);
	useEffect(() => {
		const done = jobs.filter(
			(j) => j.status === "done" && !hidden.includes(j.id),
		);
		if (!done.length) return;
		const t = setTimeout(
			() => setHidden((h) => [...h, ...done.map((j) => j.id)]),
			4000,
		);
		return () => clearTimeout(t);
	}, [jobs, hidden]);
	return jobs.filter((j) => !hidden.includes(j.id));
}

/** The one line a job comes down to. */
function label(j: Job) {
	if (j.status === "queued") return `${j.vendor} import queued`;
	if (j.status === "done") return `${j.vendor} history imported`;
	if (j.status === "failed") return `${j.vendor} import failed`;
	return `Importing ${j.vendor} · ${pct(j)}%`;
}

/** The job to show when there's room for one: running first, then failed, queued, done. */
function lead(jobs: Job[]) {
	const order = { running: 0, failed: 1, queued: 2, done: 3 };
	return [...jobs].sort((a, b) => order[a.status] - order[b.status])[0];
}

function StatusIcon({ job, className }: { job: Job; className?: string }) {
	if (job.status === "done")
		return <Check className={cn("size-3.5 text-[#2f7a45]", className)} />;
	if (job.status === "failed")
		return (
			<AlertCircle className={cn("size-3.5 text-destructive", className)} />
		);
	return (
		<Loader2
			className={cn(
				"size-3.5 animate-spin text-muted-foreground",
				job.status === "queued" && "animate-none opacity-60",
				className,
			)}
		/>
	);
}

/* ---------------- A: compact pill ---------------- */

function Pill({ jobs }: { jobs: Job[] }) {
	const j = lead(jobs);
	if (!j) return null;
	const more = jobs.filter((x) => x !== j && x.status !== "done").length;
	return (
		<span
			role="status"
			className={cn(
				"flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-opacity",
				j.status === "failed"
					? "border-destructive/30 bg-destructive/5 text-destructive"
					: j.status === "done"
						? "border-[#b9d6a8] bg-[#f1f8ec] text-[#2f5a3a]"
						: "bg-background text-foreground",
			)}
		>
			<StatusIcon job={j} />
			<span className="hidden sm:inline">{label(j)}</span>
			<span className="sm:hidden">
				{j.status === "running"
					? `${pct(j)}%`
					: j.status === "failed"
						? "Failed"
						: j.status === "done"
							? "Done"
							: "Queued"}
			</span>
			{more > 0 && <span className="text-muted-foreground">+{more}</span>}
		</span>
	);
}

/* ---------------- B: ring ---------------- */

function Ring({ jobs }: { jobs: Job[] }) {
	const j = lead(jobs);
	if (!j) return null;
	const r = 9;
	const c = 2 * Math.PI * r;
	const p = pct(j);
	const color =
		j.status === "failed"
			? "#a1301f"
			: j.status === "done"
				? "#2f7a45"
				: "#2d5a3c";
	return (
		<span role="status" title={label(j)} className="flex items-center gap-2">
			<span className="hidden text-xs text-muted-foreground sm:inline">
				{j.status === "running"
					? `${j.vendor} · ${monthYear(j.cursor ?? j.startDate)}`
					: label(j)}
			</span>
			<span className="relative flex size-7 items-center justify-center">
				<svg
					viewBox="0 0 24 24"
					className="absolute inset-0 size-7 -rotate-90"
					aria-hidden
				>
					<circle
						cx="12"
						cy="12"
						r={r}
						fill="none"
						stroke="currentColor"
						strokeWidth="2.5"
						className="text-muted"
					/>
					<circle
						cx="12"
						cy="12"
						r={r}
						fill="none"
						stroke={color}
						strokeWidth="2.5"
						strokeLinecap="round"
						strokeDasharray={c}
						strokeDashoffset={j.status === "failed" ? 0 : c * (1 - p / 100)}
						className={cn(
							"transition-[stroke-dashoffset] duration-500",
							j.status === "queued" && "animate-pulse",
						)}
					/>
				</svg>
				{j.status === "done" ? (
					<Check className="size-3 text-[#2f7a45]" />
				) : j.status === "failed" ? (
					<span className="text-[10px] font-bold text-destructive">!</span>
				) : (
					<span className="text-[8px] font-semibold tabular-nums">{p}</span>
				)}
			</span>
			<span className="sr-only">{label(j)}</span>
		</span>
	);
}

/* ---------------- C: text and bar ---------------- */

function TextBar({ jobs }: { jobs: Job[] }) {
	const j = lead(jobs);
	if (!j) return null;
	const sub =
		j.status === "running"
			? `Up to ${monthYear(j.cursor ?? j.startDate)}`
			: j.status === "failed"
				? (j.error ?? "Try connecting again")
				: j.status === "queued"
					? "Starting soon"
					: "All caught up";
	return (
		<span role="status" className="flex flex-col items-end gap-1">
			<span className="flex items-baseline gap-2 text-xs">
				<span
					className={cn(
						"font-medium",
						j.status === "failed" && "text-destructive",
					)}
				>
					{j.status === "running" ? `Importing ${j.vendor} history` : label(j)}
				</span>
				<span className="hidden text-muted-foreground sm:inline">{sub}</span>
			</span>
			<span className="h-1 w-28 overflow-hidden rounded-full bg-muted sm:w-40">
				<span
					className={cn(
						"block h-full rounded-full transition-[width] duration-500",
						j.status === "failed" ? "bg-destructive" : "bg-[#2d5a3c]",
						j.status === "queued" && "w-1/4 animate-pulse",
					)}
					style={
						j.status === "queued"
							? undefined
							: { width: `${j.status === "failed" ? 100 : pct(j)}%` }
					}
				/>
			</span>
		</span>
	);
}

/* ---------------- D: popover with details ---------------- */

function Details({ jobs }: { jobs: Job[] }) {
	const j = lead(jobs);
	if (!j) return null;
	return (
		<Popover>
			<PopoverTrigger
				className={cn(
					"flex h-7 items-center gap-1.5 rounded-full border bg-background px-2.5 text-xs font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
					j.status === "failed" && "border-destructive/30 text-destructive",
				)}
			>
				<StatusIcon job={j} />
				<span className="hidden sm:inline">
					{jobs.length > 1 ? `${jobs.length} imports` : label(j)}
				</span>
				<span className="sm:hidden">
					{j.status === "running" ? `${pct(j)}%` : jobs.length}
				</span>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-80 p-0">
				<ul className="divide-y">
					{jobs.map((x) => (
						<li key={x.id} className="space-y-2 p-4">
							<div className="flex items-center gap-2 text-sm font-medium">
								<StatusIcon job={x} />
								{x.vendor}
								<span className="ml-auto text-xs font-normal text-muted-foreground">
									{x.status === "running" ? `${pct(x)}%` : x.status}
								</span>
							</div>
							{x.status !== "failed" && (
								<div className="h-1 overflow-hidden rounded-full bg-muted">
									<div
										className="h-full rounded-full bg-[#2d5a3c] transition-[width] duration-500"
										style={{ width: `${pct(x)}%` }}
									/>
								</div>
							)}
							<p className="text-xs text-muted-foreground">
								{x.status === "running"
									? `Imported ${monthYear(x.startDate)} to ${monthYear(x.cursor ?? x.startDate)}; your charts fill in as it goes.`
									: x.status === "queued"
										? `From ${monthYear(x.startDate)}, after the import before it.`
										: x.status === "done"
											? `${monthYear(x.startDate)} to today, imported.`
											: `${x.error}. Disconnect and connect again in Profile.`}
							</p>
						</li>
					))}
				</ul>
			</PopoverContent>
		</Popover>
	);
}

/* ---------------- the page ---------------- */

const VARIANTS = [
	{ key: "A", name: "Pill", C: Pill },
	{ key: "B", name: "Ring", C: Ring },
	{ key: "C", name: "Text + bar", C: TextBar },
	{ key: "D", name: "Popover", C: Details },
] as const;

const ShellLinkProto: ShellLink = ({ href, ...props }) => (
	<a href={href} {...props} />
);

function Prototype() {
	const [variant, setVariant] = useState(0);
	const [scenario, setScenario] = useState<Scenario>("importing");
	const V = VARIANTS[variant] ?? VARIANTS[0];

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "ArrowRight") setVariant((v) => (v + 1) % VARIANTS.length);
			if (e.key === "ArrowLeft")
				setVariant((v) => (v + VARIANTS.length - 1) % VARIANTS.length);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	return (
		<>
			<AppShell
				app="Tillia"
				icon={BrandMark}
				nav={[
					{ href: "/prototype/import-progress", label: "Home", icon: Home },
					{ href: "#data", label: "All data", icon: LayoutGrid },
					{ href: "#profile", label: "Profile", icon: User },
				]}
				path="/prototype/import-progress"
				Link={ShellLinkProto}
				user={{ name: "Sam", email: "me@example.com" }}
				onSignOut={() => {}}
				version="prototype"
				status={<Simulated key={scenario} scenario={scenario} View={V.C} />}
			>
				<PageHeader
					title="Home"
					description="Simulated jobs; nothing here is real."
				/>
				<p className="text-sm text-muted-foreground">
					← → switch variant. The state buttons restart the simulation. Done
					fades after 4 s.{" "}
					<Link to="/home" className="underline">
						Real dashboard
					</Link>
				</p>
			</AppShell>
			<div className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 flex-wrap items-center justify-center gap-1 rounded-2xl bg-black/85 p-1.5 text-xs text-white shadow-lg md:bottom-4">
				{VARIANTS.map((v, i) => (
					<button
						key={v.key}
						type="button"
						onClick={() => setVariant(i)}
						className={cn(
							"rounded-full px-2.5 py-1",
							i === variant ? "bg-white text-black" : "hover:bg-white/20",
						)}
					>
						{v.key} {v.name}
					</button>
				))}
				<span className="mx-1 h-4 w-px bg-white/30" />
				{SCENARIOS.map((s) => (
					<button
						key={s}
						type="button"
						onClick={() => setScenario(s)}
						className={cn(
							"rounded-full px-2.5 py-1",
							s === scenario ? "bg-white/30" : "hover:bg-white/20",
						)}
					>
						{s}
					</button>
				))}
			</div>
		</>
	);
}

/** One run of a scenario; a new key starts it over. */
function Simulated({
	scenario,
	View,
}: {
	scenario: Scenario;
	View: (props: { jobs: Job[] }) => React.ReactNode;
}) {
	const jobs = useVisible(useSimulatedJobs(scenario));
	return <View jobs={jobs} />;
}
