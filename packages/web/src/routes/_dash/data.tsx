import { useQueries, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { format } from "date-fns";
import { LineChart, TestTube } from "lucide-react";
import { markersOptions } from "@/api/labs.query";
import { trendsOptions, typesOptions } from "@/api/trends.query";
import { MarkerCard } from "@/components/marker-card";
import { MetricCard } from "@/components/metric-card";
import { NoData } from "@/components/no-data";
import { Button } from "@/components/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { dataAreas, rawMetric, readings, referenceTypes } from "@/lib/metrics";

// Tailwind's red-500: Blood's colour.
const RED = "oklch(0.637 0.237 25.331)";

export const Route = createFileRoute("/_dash/data")({
	component: RouteComponent,
});

/** Every type stored, raw, plus what's worked out from runs and the blood
 *  markers from lab reports: one card each, by area whatever the source,
 *  each opening its own chart. An area with nothing yet says so. */
function RouteComponent() {
	const { data: all = [], isPending } = useQuery(typesOptions);
	const markers = useQuery(markersOptions);
	const types = all.filter((t) => !referenceTypes.has(t.type));
	// From each type's first reading: a year back would hide older ones (height).
	const endDate = format(new Date(), "yyyy-MM-dd");
	// Every type is fetched, hidden ones too: diastolic draws on systolic's card.
	const results = useQueries({
		queries: all.map((t) =>
			trendsOptions(
				t.type,
				t.first ? format(new Date(t.first), "yyyy-MM-dd") : undefined,
				endDate,
			),
		),
	});
	const byEntity = new Map(
		all.map((t, i) => [t.type, readings(results[i]?.data)]),
	);

	// All at once: cards arriving one request at a time jumped the page about.
	if (isPending || markers.isPending || results.some((r) => r.isPending))
		return (
			<div className="flex flex-col gap-8">
				{[...dataAreas, { title: "Blood", icon: TestTube, color: RED }].map(
					(a) => (
						<section key={a.title} className="flex flex-col gap-3">
							<h3 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
								<a.icon className="size-5" style={{ color: a.color }} />
								{a.title}
							</h3>
							<div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
								{[0, 1, 2, 3, 4].map((i) => (
									<Skeleton key={i} className="h-32 w-full rounded-3xl" />
								))}
							</div>
						</section>
					),
				)}
			</div>
		);
	const byType = new Map(types.map((t) => [t.type, t]));
	const placed = new Set(dataAreas.flatMap((a) => a.types));
	const other = types.filter((t) => !placed.has(t.type));
	const sections = [
		...dataAreas.map((a) => ({
			...a,
			types: a.types.flatMap((k) => byType.get(k) ?? []),
		})),
		// Only when something doesn't fit an area: it's not an area to fill.
		...(other.length > 0
			? [{ title: "Other", icon: LineChart, color: undefined, types: other }]
			: []),
	];
	const bloodMarkers = markers.data ?? [];

	return (
		<div className="flex flex-col gap-8">
			{sections.map((a) => (
				<section key={a.title} className="flex flex-col gap-3">
					<h3 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
						<a.icon className="size-5" style={{ color: a.color }} />
						{a.title}
					</h3>
					{a.types.length === 0 ? (
						<NoData
							icon={a.icon}
							title={`No ${a.title.toLowerCase()} data yet`}
						/>
					) : (
						<div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
							{a.types.map((t) => (
								<MetricCard
									key={t.type}
									metricKey={t.type}
									metric={rawMetric(t, all)}
									byEntity={byEntity}
								/>
							))}
						</div>
					)}
				</section>
			))}
			<section className="flex flex-col gap-3">
				<h3 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
					<TestTube className="size-5" style={{ color: RED }} />
					Blood
				</h3>
				{markers.isError ? (
					<p className="text-sm text-muted-foreground">
						Couldn't load blood markers: {markers.error.message}
					</p>
				) : bloodMarkers.length === 0 ? (
					// Like the areas' NoData, but blood comes from lab reports, not
					// an integration, so the way out is Documents.
					<Empty className="gap-3 rounded-3xl border p-6">
						<EmptyHeader>
							<EmptyMedia variant="icon">
								<TestTube />
							</EmptyMedia>
							<EmptyTitle className="text-base">No blood data yet</EmptyTitle>
							<EmptyDescription>
								Add a lab report in Documents. Values appear here once reviewed.
							</EmptyDescription>
						</EmptyHeader>
						<EmptyContent>
							<Button
								variant="outline"
								size="sm"
								nativeButton={false}
								render={<Link to="/records" />}
							>
								Documents
							</Button>
						</EmptyContent>
					</Empty>
				) : (
					<div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
						{bloodMarkers.map((m) => (
							<MarkerCard key={m.key} marker={m} />
						))}
					</div>
				)}
			</section>
		</div>
	);
}
