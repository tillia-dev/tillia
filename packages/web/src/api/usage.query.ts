import {
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import { client } from "@/lib/hono";

/** The daily usage report and the owner's answer about it. Owner only. */
export const usageReportOptions = queryOptions({
	queryKey: ["usage-report"],
	queryFn: async () => {
		const res = await client.api.instance["usage-report"].$get();
		if (!res.ok) throw new Error(`/api/instance/usage-report: ${res.status}`);
		return res.json();
	},
});

export function useAllowUsageReport() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (on: boolean) => {
			const res = await client.api.instance["usage-report"].$put({
				json: { on },
			});
			if (!res.ok) throw new Error(`/api/instance/usage-report: ${res.status}`);
		},
		onSuccess: () => queryClient.invalidateQueries(usageReportOptions),
	});
}
