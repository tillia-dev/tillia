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
import { t } from "@/i18n";
import { dataAreas, rawMetric, readings, referenceTypes } from "@/lib/metrics";

const BLOOD = "var(--area-blood)";

export const Route = createFileRoute("/_dash/data")({
	component: RouteComponent,
});

/** Every type stored, raw, plus what's worked out from runs and the blood
 *  markers from lab reports: one card each, by area whatever the source,
 *  each opening its own chart. An area with nothing yet says so. */
function RouteComponent() {
	const { data: all = [], isPending } = useQuery(typesOptions);
	const markers = useQuery(markersOptions);
	const types = all.filter((d) => !referenceTypes.has(d.type));
	// From each type's first reading: a year back would hide older ones (height).
	const endDate = format(new Date(), "yyyy-MM-dd");
	// Every type is fetched, hidden ones too: diastolic draws on systolic's card.
	const results = useQueries({
		queries: all.map((d) =>
			trendsOptions(
				d.type,
				d.first ? format(new Date(d.first), "yyyy-MM-dd") : undefined,
				endDate,
			),
		),
	});
	const byEntity = new Map(
		all.map((d, i) => [d.type, readings(results[i]?.data)]),
	);

	// All at once: cards arriving one request at a time jumped the page about.
	if (isPending || markers.isPending || results.some((r) => r.isPending))
		return (
			<div className="flex flex-col gap-8">
				{[
					...dataAreas,
					{ title: t("metrics.areas.blood"), icon: TestTube, color: BLOOD },
				].map((a) => (
					<section key={a.title} className="flex flex-col gap-3">
						<h3 className="flex items-center gap-2 title-section">
							<a.icon className="size-5" style={{ color: a.color }} />
							{a.title}
						</h3>
						<div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
							{[0, 1, 2, 3, 4].map((i) => (
								<Skeleton key={i} className="h-32 w-full rounded-3xl" />
							))}
						</div>
					</section>
				))}
			</div>
		);
	const byType = new Map(types.map((d) => [d.type, d]));
	const placed = new Set(dataAreas.flatMap((a) => a.types));
	const other = types.filter((d) => !placed.has(d.type));
	const sections = [
		...dataAreas.map((a) => ({
			...a,
			types: a.types.flatMap((k) => byType.get(k) ?? []),
		})),
		// Only when something doesn't fit an area: it's not an area to fill.
		...(other.length > 0
			? [
					{
						title: t("metrics.areas.other"),
						empty: "",
						icon: LineChart,
						color: undefined,
						types: other,
					},
				]
			: []),
	];
	const bloodMarkers = markers.data ?? [];

	return (
		<div className="flex flex-col gap-8">
			{sections.map((a) => (
				<section key={a.title} className="flex flex-col gap-3">
					<h3 className="flex items-center gap-2 title-section">
						<a.icon className="size-5" style={{ color: a.color }} />
						{a.title}
					</h3>
					{a.types.length === 0 ? (
						<NoData icon={a.icon} title={a.empty} />
					) : (
						<div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
							{a.types.map((d) => (
								<MetricCard
									key={d.type}
									metricKey={d.type}
									metric={rawMetric(d, all)}
									byEntity={byEntity}
								/>
							))}
						</div>
					)}
				</section>
			))}
			<section className="flex flex-col gap-3">
				<h3 className="flex items-center gap-2 title-section">
					<TestTube className="size-5" style={{ color: BLOOD }} />
					{t("metrics.areas.blood")}
				</h3>
				{markers.isError ? (
					<p className="text-sm text-muted-foreground">
						{t("metrics.data.markersFailed", {
							reason: markers.error.message,
						})}
					</p>
				) : bloodMarkers.length === 0 ? (
					// Like the areas' NoData, but blood comes from lab reports, not
					// an integration, so the way out is Documents.
					<Empty className="gap-3 rounded-3xl border p-6">
						<EmptyHeader>
							<EmptyMedia variant="icon">
								<TestTube />
							</EmptyMedia>
							<EmptyTitle>{t("metrics.data.noBlood")}</EmptyTitle>
							<EmptyDescription>{t("metrics.data.addReport")}</EmptyDescription>
						</EmptyHeader>
						<EmptyContent>
							<Button
								variant="outline"
								size="sm"
								nativeButton={false}
								render={<Link to="/records" />}
							>
								{t("metrics.data.documents")}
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
