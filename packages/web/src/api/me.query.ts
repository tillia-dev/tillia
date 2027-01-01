import {
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import type { InferResponseType } from "hono/client";
import { followMember, type Locale } from "@/i18n";
import { client } from "@/lib/hono";

type Me = InferResponseType<typeof client.api.me.$get, 200>;

/** What tillia itself knows about the signed-in user. */
export const meOptions = queryOptions({
	queryKey: ["me"],
	queryFn: async () => {
		const res = await client.api.me.$get();
		if (!res.ok) throw new Error(`/api/me: ${res.status}`);
		const me = await res.json();
		// Here, so nothing of a profile shows before its language does.
		await followMember(me.locale);
		return me;
	},
	staleTime: 60 * 1000,
	// Polled so a session that ended elsewhere (signed out, expired) shows
	// sign-in within 15 s, through the 401 handler in lib/hono.ts.
	refetchInterval: 15 * 1000,
});

/**
 * Sets name, sex, birth date (null clears those two) and/or language, or marks
 * onboarding finished; the profile refetches.
 */
export function useUpdateMe() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (body: {
			name?: string;
			sex?: "male" | "female" | null;
			birthDate?: string | null;
			locale?: Locale;
			onboarded?: true;
		}) => {
			const res = await client.api.me.$patch({ json: body });
			if (!res.ok) throw new Error(`/api/me: ${res.status}`);
		},
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me"] }),
	});
}

/** One experimental feature on or off; the profile refetches, and the app follows. */
export function useSetFeatureFlag() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async ({
			flag,
			enabled,
		}: {
			flag: Me["featureFlags"][number];
			enabled: boolean;
		}) => {
			const res = await client.api.me["feature-flags"][":flag"].$put({
				param: { flag },
				json: { enabled },
			});
			if (!res.ok) throw new Error(`/api/me/feature-flags: ${res.status}`);
		},
		onSuccess: () => queryClient.invalidateQueries(meOptions),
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
