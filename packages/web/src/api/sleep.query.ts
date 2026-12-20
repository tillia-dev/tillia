import { queryOptions, useQuery } from "@tanstack/react-query";
import { client } from "@/lib/hono";

async function fn(date: string) {
	const res = await client.api.sleep[":date"].$get({ param: { date } });
	// No night recorded: nights are only stored from the sync onwards.
	if (res.status === 404) return null;
	if (!res.ok) throw new Error(`sleep ${date}: ${res.status}`);
	return res.json();
}

export type SleepNight = NonNullable<Awaited<ReturnType<typeof fn>>>;

/** `date`: the day woken up (YYYY-MM-DD), or "latest". */
export function useSleepNight(date = "latest", enabled = true) {
	return useQuery(
		queryOptions({
			queryKey: ["sleep", date],
			queryFn: () => fn(date),
			staleTime: 60 * 1000,
			enabled,
		}),
	);
}

/** Every recorded night's date, oldest first. */
export function useSleepDates(enabled = true) {
	return useQuery(
		queryOptions({
			queryKey: ["sleep-dates"],
			enabled,
			queryFn: async () => {
				const res = await client.api.sleep.$get();
				if (!res.ok) throw new Error(`sleep dates: ${res.status}`);
				return (await res.json()).dates;
			},
			staleTime: 60 * 1000,
		}),
	);
}
