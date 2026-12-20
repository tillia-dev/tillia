import { createFileRoute, notFound } from "@tanstack/react-router";
import { useActivities } from "@/api/activities.query";
import { BackButton } from "@/components/back-button";
import { MetricCard } from "@/components/metric-card";
import { Skeleton } from "@/components/ui/skeleton";
import {
	type AreaKey,
	areas,
	metrics,
	toneClass,
	useReadings,
} from "@/lib/metrics";
import { weekScores } from "@/lib/scores";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_dash/area/$area")({
	beforeLoad: ({ params }) => {
		if (!(params.area in areas)) throw notFound();
	},
	component: RouteComponent,
});

const trendWords = {
	up: "up on last week",
	down: "down on last week",
	flat: "steady on last week",
};

/** Withings' area page: the week's figure, then the area's measurements,
 *  most recent first. */
function RouteComponent() {
	const { area: key } = Route.useParams();
	const area = areas[key as AreaKey];
	const Icon = area.icon;
	const { byEntity, isPending } = useReadings();
	const { activities } = useActivities(40);

	const score = weekScores(byEntity, activities).find((s) => s.key === key);
	// Most recently measured first, as Withings lists them.
	const measured = area.metrics
		.map((m) => ({ key: m, latest: byEntity.get(metrics[m].entity)?.at(-1) }))
		.filter((m) => m.latest)
		.sort(
			(a, b) =>
				(b.latest?.date.getTime() ?? 0) - (a.latest?.date.getTime() ?? 0),
		);

	return (
		<div className="flex flex-col gap-6">
			<div className="flex items-center gap-2">
				<BackButton />
				<Icon className={cn("ml-2 size-5 shrink-0", toneClass[area.tone])} />
				<h2
					className={cn(
						"text-lg leading-tight font-semibold",
						toneClass[area.tone],
					)}
				>
					{area.title}
				</h2>
			</div>

			{score?.value != null && (
				<div className="flex flex-col gap-1">
					<span className="text-sm text-muted-foreground">This week</span>
					<span className="flex items-baseline gap-1">
						<span className="text-5xl font-semibold tracking-tight tabular-nums">
							{score.value}
						</span>
						<span className="text-lg font-semibold">{score.unit}</span>
					</span>
					{score.trend && (
						<span className={cn("text-sm", toneClass[area.tone])}>
							{trendWords[score.trend]}
						</span>
					)}
				</div>
			)}

			<section className="flex flex-col gap-3">
				<h3 className="text-xl font-semibold tracking-tight">
					Latest measurements
				</h3>
				{isPending
					? [0, 1, 2].map((i) => (
							<Skeleton key={i} className="h-32 w-full rounded-3xl" />
						))
					: measured.map(({ key: m }) => (
							<MetricCard key={m} metricKey={m} byEntity={byEntity} />
						))}
			</section>
		</div>
	);
}
