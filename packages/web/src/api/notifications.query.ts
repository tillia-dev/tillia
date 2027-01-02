import {
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import { t } from "@/i18n";
import { client } from "@/lib/hono";

/** The ntfy server (null: alerts are off here) and whether a topic is saved. */
export const notificationsOptions = queryOptions({
	queryKey: ["notifications"],
	queryFn: async () => {
		const res = await client.api.notifications.$get();
		if (!res.ok) throw new Error(`/api/notifications: ${res.status}`);
		return res.json();
	},
});

/** The server's own message when it gave one. */
async function failure(res: { json(): Promise<unknown> }, fallback: string) {
	const body = await res.json().catch(() => null);
	return new Error(
		body &&
			typeof body === "object" &&
			"error" in body &&
			typeof body.error === "string"
			? body.error
			: fallback,
	);
}

export function useSaveTopic() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (topic: string) => {
			const res = await client.api.notifications.ntfy.$put({
				json: { topic },
			});
			if (!res.ok) throw await failure(res, t("connect.errors.saveTopic"));
		},
		// The topic is a secret: not kept in the mutation cache.
		gcTime: 0,
		onSuccess: () => queryClient.invalidateQueries(notificationsOptions),
	});
}

export function useRemoveTopic() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async () => {
			const res = await client.api.notifications.ntfy.$delete();
			if (!res.ok) throw await failure(res, t("connect.errors.removeTopic"));
		},
		onSuccess: () => queryClient.invalidateQueries(notificationsOptions),
	});
}

export function useSendTest() {
	return useMutation({
		mutationFn: async () => {
			const res = await client.api.notifications.ntfy.test.$post();
			if (!res.ok) throw await failure(res, t("connect.errors.sendTest"));
		},
	});
}
