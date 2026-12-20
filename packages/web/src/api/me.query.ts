import {
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import { client } from "@/lib/hono";

/** What tillia itself knows about the signed-in user. */
export const meOptions = queryOptions({
	queryKey: ["me"],
	queryFn: async () => {
		const res = await client.api.me.$get();
		if (!res.ok) throw new Error(`/api/me: ${res.status}`);
		return res.json();
	},
	staleTime: 60 * 1000,
	// Polled so a session that ended elsewhere (signed out, expired) shows
	// sign-in within 15 s, through the 401 handler in lib/hono.ts.
	refetchInterval: 15 * 1000,
});

/**
 * Sets name, sex and/or birth date (null clears sex or birth date), or marks
 * onboarding finished; the profile refetches.
 */
export function useUpdateMe() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (body: {
			name?: string;
			sex?: "male" | "female" | null;
			birthDate?: string | null;
			onboarded?: true;
		}) => {
			const res = await client.api.me.$patch({ json: body });
			if (!res.ok) throw new Error(`/api/me: ${res.status}`);
		},
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me"] }),
	});
}

/** Weight (kg) and/or height (cm) as typed, saved as today's readings. */
export function useSaveBody() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (body: { weightKg?: number; heightCm?: number }) => {
			const res = await client.api.me.body.$post({ json: body });
			if (!res.ok) throw new Error(`/api/me/body: ${res.status}`);
		},
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["trends"] }),
	});
}
