import { queryOptions } from "@tanstack/react-query";
import { client } from "@/lib/hono";

/**
 * What this install has set up (Withings, the garmin service, a reading
 * service for documents), fixed for the server's lifetime, and its version,
 * with a newer one once there is one: an installed app can stay open for days.
 */
export const instanceOptions = queryOptions({
	queryKey: ["instance"],
	queryFn: async () => {
		const res = await client.api.instance.$get();
		if (!res.ok) throw new Error(`/api/instance: ${res.status}`);
		return res.json();
	},
	staleTime: 60 * 60 * 1000,
});
