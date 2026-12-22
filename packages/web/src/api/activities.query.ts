import { queryOptions, useQuery } from "@tanstack/react-query";
import type {
	ActivityKind,
	ActivityLap,
	ActivityMetrics,
	ActivityRoutePoint,
	ActivitySeries,
	ActivityWeather,
	ActivityZone,
	ExerciseSet,
} from "@tillia/api";
import type { InferRequestType, InferResponseType } from "hono/client";
import { apiFetch, client } from "@/lib/hono";

export type {
	ActivityKind,
	ActivityLap,
	ActivityMetrics,
	ActivitySeries,
	ActivityZone,
	ExerciseSet,
};

/**
 * Everything past the identity and timing fields lives in `metrics`, which
 * is a union discriminated on the sport - a run has pace and running
 * dynamics, a strength session has sets and reps.
 */
export type Activity = {
	id: string;
	garminActivityId: string;
	name: string | null;
	typeKey: string;
	startTimeLocal: string;
	startTimeGmt: string;
	distanceM: number | null;
	durationS: number | null;
	metrics: ActivityMetrics | null;
	/** [lat, lon] outline for a thumbnail, once details were fetched. */
	routePreview?: [number, number][] | null;
};

export type ActivityDetails = {
	pointCount: number | null;
	route: ActivityRoutePoint[] | null;
	series: ActivitySeries | null;
	splits: ActivityLap[] | null;
	weather: ActivityWeather | null;
	hrZones: ActivityZone[] | null;
	powerZones: ActivityZone[] | null;
	exerciseSets: ExerciseSet[] | null;
};

async function get<T>(path: string): Promise<T> {
	const res = await apiFetch(`/api${path}`);

	if (!res.ok) {
		throw new Error(`Request failed: ${res.status}`);
	}

	return res.json() as Promise<T>;
}

/**
 * What the list is narrowed to: sports (`kinds`, all when absent) and a
 * window of days, `YYYY-MM-DD` both ends inclusive.
 */
export type ActivityFilter = {
	kinds?: ActivityKind[] | undefined;
	startDate?: string | undefined;
	endDate?: string | undefined;
};

export function activitiesOptions(
	limit = 50,
	offset = 0,
	kind?: ActivityKind,
	filter: ActivityFilter = {},
) {
	const params = new URLSearchParams({
		limit: String(limit),
		offset: String(offset),
	});
	const kinds = kind ? [kind] : filter.kinds;
	if (kinds) params.set("kinds", kinds.join(","));
	if (filter.startDate) params.set("startDate", filter.startDate);
	if (filter.endDate) params.set("endDate", filter.endDate);
	return queryOptions({
		queryKey: ["activities", params.toString()],
		queryFn: () =>
			get<{ activities: Activity[]; total: number }>(`/activities?${params}`),
		staleTime: 30 * 1000,
	});
}

export function useActivities(
	limit = 50,
	offset = 0,
	kind?: ActivityKind,
	filter?: ActivityFilter,
) {
	const { data, ...query } = useQuery(
		activitiesOptions(limit, offset, kind, filter),
	);

	return {
		activities: data?.activities ?? [],
		total: data?.total ?? 0,
		...query,
	};
}

export function activityOptions(id: string) {
	return queryOptions({
		queryKey: ["activity", id],
		queryFn: () =>
			get<{
				activity: Activity;
				details: ActivityDetails | null;
				detailsError?: string;
			}>(`/activities/${id}`),
		// Details are fetched from Garmin on first view, so the first load of
		// an activity is slow; once cached server-side it never refetches.
		staleTime: 5 * 60 * 1000,
	});
}

export function useActivity(id: string) {
	const { data, ...query } = useQuery(activityOptions(id));

	return {
		activity: data?.activity,
		details: data?.details ?? null,
		detailsError: data?.detailsError,
		...query,
	};
}

/** The overview's periods; the API decides each one's buckets. */
export type SummaryRange = NonNullable<
	InferRequestType<typeof client.api.activities.summary.$get>["query"]["range"]
>;

export type ActivitySummary = InferResponseType<
	typeof client.api.activities.summary.$get,
	200
>;

/** Fitness, fatigue and form up to `today`, the member's local date. */
export function fitnessOptions(today: string) {
	return queryOptions({
		queryKey: ["activities", "fitness", today],
		queryFn: async () => {
			const res = await client.api.activities.fitness.$get({
				query: { today },
			});
			if (!res.ok) throw new Error(`/api/activities/fitness: ${res.status}`);
			return res.json();
		},
		staleTime: 30 * 1000,
	});
}

/** `kinds` narrows every total to those sports; all when absent. */
export function summaryOptions(range: SummaryRange, kinds?: ActivityKind[]) {
	return queryOptions({
		queryKey: ["activities", "summary", range, kinds?.join(",") ?? "all"],
		queryFn: async () => {
			const res = await client.api.activities.summary.$get({
				query: { range, ...(kinds ? { kinds: kinds.join(",") } : {}) },
			});
			if (!res.ok) throw new Error(`/api/activities/summary: ${res.status}`);
			return res.json();
		},
		staleTime: 30 * 1000,
		// Switching period or sports keeps the last answer up while the next
		// one loads, rather than flashing skeletons.
		placeholderData: (previous) => previous,
	});
}
