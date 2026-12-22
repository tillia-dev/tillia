import { createFileRoute, Link } from "@tanstack/react-router";
import { parseISO } from "date-fns";
import { ChevronRight } from "lucide-react";
import {
	type CSSProperties,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";
import { BloodAreas } from "@/components/home/blood-areas";
import { BloodResults } from "@/components/home/blood-results";
import { BloodTestPrompt } from "@/components/home/blood-test-prompt";
import { BodyTile, TrainingTile } from "@/components/home/body-tiles";
import { FlagsCard } from "@/components/home/flags";
import {
	AgeAndPressure,
	HrvTile,
	RestingHeartRateTile,
} from "@/components/home/heart-tiles";
import { DocumentsCard, TimelineCard } from "@/components/home/island";
import { useHomeData } from "@/components/home/use-home";
import { when } from "@/components/metric-card";
import { ScoreRow } from "@/components/score-row";
import { SleepNightCard } from "@/components/sleep-night";
import { SyncNotice } from "@/components/sync-notice";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_dash/home")({
	component: RouteComponent,
});

function RouteComponent() {
	const d = useHomeData();

	if (d.pending) {
		return (
			<div className="flex flex-col gap-3">
				<Skeleton className="mt-2 h-6 w-32" />
				{[0, 1, 2].map((i) => (
					<Skeleton key={i} className="h-32 w-full rounded-3xl" />
				))}
			</div>
		);
	}

	if (d.stats.length === 0 && !d.night && d.markers.length === 0) {
		return (
			<>
				<SyncNotice />
				<Empty>
					<EmptyDescription>
						Nothing measured in the past year. Connect Withings or Garmin in
						Settings, or add a lab report under Documents.
					</EmptyDescription>
				</Empty>
			</>
		);
	}

	return (
		<div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6">
			<div className="flex flex-col gap-8">
				{/* On a phone the column below comes last, too late for this. */}
				<SyncNotice className="lg:hidden" />
				<ScoreRow byEntity={d.byEntity} />
				<FlagsCard d={d} />
				{d.night && (
					<Link
						to="/metric/$metric"
						params={{ metric: "sleep" }}
						className="block"
					>
						<SleepNightCard
							night={d.night}
							aside={
								<span className="flex items-center gap-1 text-sm text-muted-foreground">
									{when(parseISO(d.night.date))}
									<ChevronRight className="size-4 text-foreground" />
								</span>
							}
						/>
					</Link>
				)}
				{/* One Documents card: here on a phone (the review prompt is the one
				    thing Home asks of you), in the sticky column from lg up. */}
				<div className="lg:hidden">
					<DocumentsCard d={d} />
				</div>
				<section className="flex flex-col gap-3">
					<h2 className="text-xl font-semibold tracking-tight">
						Heart & blood
					</h2>
					<div className="grid gap-3 md:grid-cols-2">
						<HrvTile d={d} />
						<RestingHeartRateTile d={d} />
						<AgeAndPressure d={d} className="md:col-span-2" />
					</div>
				</section>
				<section className="flex flex-col gap-3">
					<div className="flex items-baseline justify-between gap-4">
						<h2 className="text-xl font-semibold tracking-tight">
							Blood results
						</h2>
						{d.markers.length > 0 && (
							<Link
								to="/records"
								search={{ tab: "blood" }}
								className="flex items-center gap-1 text-sm text-muted-foreground"
							>
								All {d.markers.length} markers
								<ChevronRight className="size-4 text-foreground" />
							</Link>
						)}
					</div>
					<BloodResults d={d} />
					<BloodAreas d={d} />
				</section>
				<section className="flex flex-col gap-3">
					<h2 className="text-xl font-semibold tracking-tight">
						Body & training
					</h2>
					<div className="grid gap-3 md:grid-cols-2">
						<BodyTile d={d} />
						<TrainingTile d={d} />
					</div>
				</section>
			</div>
			<StickyAside>
				<SyncNotice className="max-lg:hidden" />
				<BloodTestPrompt d={d} />
				<div className="max-lg:hidden">
					<DocumentsCard d={d} />
				</div>
				<TimelineCard d={d} />
			</StickyAside>
		</div>
	);
}

/** Below the header (top-20), like before. */
const STICKY_TOP = 80;
/** The gap kept under the column once its bottom is reached. */
const STICKY_BOTTOM = 24;

/**
 * Sticky the way X's sidebar is: a column taller than the window scrolls
 * with the page until its bottom edge is in view, then stays there, so its
 * last card's border shows while you scroll instead of only at the page's
 * end. A shorter column sticks under the header as before.
 */
function StickyAside({ children }: { children: ReactNode }) {
	const ref = useRef<HTMLElement>(null);
	const [top, setTop] = useState(STICKY_TOP);
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		const update = () =>
			setTop(
				Math.min(
					STICKY_TOP,
					window.innerHeight - el.offsetHeight - STICKY_BOTTOM,
				),
			);
		update();
		const observer = new ResizeObserver(update);
		observer.observe(el);
		window.addEventListener("resize", update);
		return () => {
			observer.disconnect();
			window.removeEventListener("resize", update);
		};
	}, []);
	return (
		<aside
			ref={ref}
			style={{ "--sticky-top": `${top}px` } as CSSProperties}
			className="flex flex-col gap-3 lg:sticky lg:top-(--sticky-top)"
		>
			{children}
		</aside>
	);
}
