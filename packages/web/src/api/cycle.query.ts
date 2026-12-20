import {
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import { format } from "date-fns";
import { client } from "@/lib/hono";

/** Every logged day, the cycles found in them and what comes next. */
export const cycleOptions = queryOptions({
	queryKey: ["cycle"],
	queryFn: async () => {
		// The browser's own date: the server's timezone may not be hers.
		const today = format(new Date(), "yyyy-MM-dd");
		const res = await client.api.cycle.$get({ query: { today } });
		if (!res.ok) throw new Error(`/api/cycle: ${res.status}`);
		return res.json();
	},
	staleTime: 60 * 1000,
});

export type CycleData = Awaited<
	ReturnType<NonNullable<typeof cycleOptions.queryFn>>
>;
export type CycleDay = CycleData["days"][number];

type DayInput = Partial<Omit<CycleDay, "date">>;

/** Sets a day's fields (null clears one, a missing key keeps it). */
export function useLogCycleDay() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async ({ date, ...json }: DayInput & { date: string }) => {
			const res = await client.api.cycle[":date"].$put({
				param: { date },
				json,
			});
			if (!res.ok) throw new Error(`/api/cycle/${date}: ${res.status}`);
		},
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cycle"] }),
	});
}

/** Forgets a logged day entirely. */
export function useDeleteCycleDay() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (date: string) => {
			const res = await client.api.cycle[":date"].$delete({ param: { date } });
			if (!res.ok) throw new Error(`/api/cycle/${date}: ${res.status}`);
		},
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cycle"] }),
	});
}
