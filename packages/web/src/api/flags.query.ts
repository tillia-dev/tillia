import { queryOptions } from "@tanstack/react-query";
import { format } from "date-fns";
import { client } from "@/lib/hono";

/** The early-warning flags active today, each against the member's own baseline. */
export const flagsOptions = queryOptions({
	queryKey: ["flags"],
	queryFn: async () => {
		// The browser's own date: the server's timezone may not be theirs.
		const today = format(new Date(), "yyyy-MM-dd");
		const res = await client.api.flags.$get({ query: { today } });
		if (!res.ok) throw new Error(`/api/flags: ${res.status}`);
		return (await res.json()).flags;
	},
	staleTime: 5 * 60 * 1000,
});
