import {
	type QueryOptions,
	queryOptions,
	type UseMutationOptions,
	useMutation,
	useQuery,
} from "@tanstack/react-query";
import { client } from "@/lib/hono";

export type UseIntegrationsReturn = Awaited<ReturnType<typeof fn>>;
type Options = QueryOptions<UseIntegrationsReturn>;

async function fn() {
	const res = await client.api.integrations.$get();

	if (res.ok) {
		return res.json();
	}

	return [];
}

export function integrationsOptions(options: Options = {}) {
	return queryOptions({
		queryKey: ["integrations"],
		queryFn: () => fn(),
		staleTime: 10 * 1000,
		// Every few seconds while a history import is queued or running, for its
		// progress; otherwise now and then, so an open app learns a sync stopped.
		refetchInterval: (query) =>
			query.state.data?.some(
				(i) => i.import?.status === "queued" || i.import?.status === "running",
			)
				? 3000
				: 5 * 60 * 1000,
		...options,
	});
}

export function useIntegrations(options: Options = {}) {
	const { data, ...query } = useQuery(integrationsOptions(options));

	return {
		integrations: data,
		...query,
	};
}

export function useDeleteIntegration(
	options: UseMutationOptions<void, Error, string> = {},
) {
	return useMutation({
		mutationKey: ["deleteIntegration"],
		mutationFn: async (id: string) => {
			const res = await client.api.integrations[":id"].$delete({
				param: { id },
			});

			if (!res.ok) {
				throw new Error("Failed to delete integration");
			}
		},
		onSuccess: (...params) => {
			options?.onSuccess?.(...params);
		},
		...options,
	});
}

export function useConnectWithings(
	options: UseMutationOptions<{ url: string }, Error, void> = {},
) {
	return useMutation({
		mutationKey: ["connectWithings"],
		mutationFn: async () => {
			const res = await client.api.withings.connect.$get();
			const json = await res.json();

			if ("error" in json) {
				throw new Error(json.error || "Failed to connect Withings");
			}

			return json;
		},
		onSuccess: (...params) => {
			options?.onSuccess?.(...params);
		},
		...options,
	});
}

export function useConnectGarmin(
	options: UseMutationOptions<
		void,
		Error,
		{ email: string; password: string }
	> = {},
) {
	return useMutation({
		mutationKey: ["connectGarmin"],
		mutationFn: async ({ email, password }) => {
			const res = await client.api.garmin.connect.$post({
				json: { email, password },
			});

			if (res.status !== 201) {
				const { error } = await res.json();
				// A validation failure (400) carries the zod error object, not a message.
				throw new Error(
					typeof error === "string" ? error : "Failed to connect Garmin",
				);
			}
		},
		onSuccess: (...params) => {
			options?.onSuccess?.(...params);
		},
		...options,
	});
}

/** Queues the walk-back history import of a Garmin or Withings integration. */
export function useImportHistory(
	options: UseMutationOptions<void, Error, "garmin" | "withings"> = {},
) {
	return useMutation({
		mutationKey: ["importHistory"],
		mutationFn: async (vendor) => {
			const res = await client.api.integrations[":vendor"].import.$post({
				param: { vendor },
				json: {},
			});
			if (!res.ok) {
				const json = await res.json();
				throw new Error(
					"error" in json && typeof json.error === "string"
						? json.error
						: "Failed to start the import",
				);
			}
		},
		...options,
	});
}

async function importWhoop(file: File) {
	const res = await client.api.import.whoop.$post({ form: { file } });
	const json = await res.json();
	if ("error" in json) throw new Error(json.error);
	return json;
}

/** What an import brought in, as the server sums it up. */
export type WhoopImportResult = Awaited<ReturnType<typeof importWhoop>>;

export function useImportWhoop(
	options: UseMutationOptions<WhoopImportResult, Error, File> = {},
) {
	return useMutation({
		mutationKey: ["importWhoop"],
		mutationFn: importWhoop,
		...options,
	});
}
