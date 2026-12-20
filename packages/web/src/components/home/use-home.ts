import { useQuery } from "@tanstack/react-query";
import { useActivities } from "@/api/activities.query";
import { documentsOptions } from "@/api/documents.query";
import { flagsOptions } from "@/api/flags.query";
import { markersOptions } from "@/api/labs.query";
import { meOptions } from "@/api/me.query";
import { useSleepNight } from "@/api/sleep.query";
import { statsOf } from "@/lib/home";
import { useReadings } from "@/lib/metrics";

/** Everything Home draws from; the queries are shared with the pages it links to. */
export function useHomeData() {
	const { data: me } = useQuery(meOptions);
	const { data: night, isPending: nightPending } = useSleepNight();
	const { byEntity, isPending: readingsPending } = useReadings();
	const { activities } = useActivities(40);
	const { data: documents } = useQuery(documentsOptions({}));
	const markers = useQuery(markersOptions);
	const { data: flags } = useQuery(flagsOptions);
	const today = new Date();
	return {
		pending: nightPending || readingsPending,
		today,
		birthDate: me?.birthDate ?? null,
		/** Accepted blood results; `markersPending` while they load. */
		markers: markers.data ?? [],
		markersPending: markers.isPending,
		night: night ?? null,
		flags: flags ?? [],
		byEntity,
		activities,
		documents: documents ?? [],
		stats: statsOf(byEntity, today),
	};
}
export type HomeData = ReturnType<typeof useHomeData>;
