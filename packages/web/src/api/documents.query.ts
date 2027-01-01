import {
	type QueryClient,
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import type { InferRequestType, InferResponseType } from "hono/client";
import { locale, t } from "@/i18n";
import { client } from "@/lib/hono";

const documents = client.api.documents;

export type DocumentSummary = InferResponseType<
	typeof documents.$get,
	200
>[number];
export type DocumentDetail = InferResponseType<
	(typeof documents)[":id"]["$get"],
	200
>;
export type LabResult = DocumentDetail["results"][number];
export type DocumentKind = DocumentSummary["kind"];
type DocumentPatch = InferRequestType<
	(typeof documents)[":id"]["$patch"]
>["json"];
type ResultPatch = InferRequestType<
	(typeof documents.results)[":resultId"]["$patch"]
>["json"];

/** Every error from the API is `{ error }`: that message, or the status. */
export async function errorOf(res: Response): Promise<Error> {
	const body = (await res.json().catch(() => null)) as {
		error?: unknown;
	} | null;
	return new Error(
		typeof body?.error === "string"
			? body.error
			: t("records.requestFailed", { status: res.status }),
	);
}

/** Still being read: worth asking again soon. */
const inProgress = (status: DocumentSummary["status"]) =>
	status === "uploaded" || status === "reading";

export function documentsOptions(filter: { kind?: DocumentKind; q?: string }) {
	return queryOptions({
		queryKey: ["documents", "list", filter.kind ?? "all", filter.q ?? ""],
		queryFn: async () => {
			const res = await documents.$get({
				query: {
					...(filter.kind ? { kind: filter.kind } : {}),
					...(filter.q ? { q: filter.q } : {}),
				},
			});
			if (!res.ok) throw await errorOf(res);
			return res.json();
		},
		// Reading takes a while: poll only while something is being read.
		refetchInterval: (query) =>
			query.state.data?.some((d) => inProgress(d.status)) ? 3000 : false,
	});
}

export function documentOptions(id: string) {
	return queryOptions({
		queryKey: ["documents", "detail", id],
		queryFn: async () => {
			const res = await documents[":id"].$get({ param: { id } });
			if (!res.ok) throw await errorOf(res);
			return res.json();
		},
		refetchInterval: (query) =>
			query.state.data && inProgress(query.state.data.status) ? 3000 : false,
	});
}

/** A change to a document is a change to the blood tests too. */
function invalidate(queryClient: QueryClient) {
	return Promise.all([
		queryClient.invalidateQueries({ queryKey: ["documents"] }),
		queryClient.invalidateQueries({ queryKey: ["labs"] }),
	]);
}

export type UploadOutcome =
	| { ok: true; id: string }
	| { ok: false; error: string; duplicateOf?: string };

/**
 * Sends one file. XHR rather than fetch: only XHR reports upload progress,
 * and a 10 MB scan on a phone connection takes long enough to want it.
 * Same origin, so the session cookie goes along.
 */
export function uploadDocument(
	file: File,
	onProgress: (fraction: number) => void,
): Promise<UploadOutcome> {
	return new Promise((resolve) => {
		const body = new FormData();
		body.append("file", file);
		const xhr = new XMLHttpRequest();
		xhr.open("POST", "/api/documents");
		// `client` says it on every other call: what the server says is shown.
		xhr.setRequestHeader("Accept-Language", locale());
		xhr.responseType = "json";
		xhr.upload.onprogress = (e) => {
			if (e.lengthComputable) onProgress(e.loaded / e.total);
		};
		xhr.onload = () => {
			const res = (xhr.response ?? {}) as { id?: string; error?: string };
			if (xhr.status === 201 && res.id) resolve({ ok: true, id: res.id });
			else
				resolve({
					ok: false,
					error:
						res.error ?? t("records.upload.failed", { status: xhr.status }),
					duplicateOf: xhr.status === 409 ? res.id : undefined,
				});
		};
		xhr.onerror = () =>
			resolve({ ok: false, error: t("records.upload.unreachable") });
		xhr.send(body);
	});
}

/** For after uploads: the lists and the summary pick the new ones up. */
export function useInvalidateRecords() {
	const queryClient = useQueryClient();
	return () => invalidate(queryClient);
}

export function useUpdateDocument(id: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (json: DocumentPatch) => {
			const res = await documents[":id"].$patch({ param: { id }, json });
			if (!res.ok) throw await errorOf(res);
			return res.json();
		},
		onSuccess: () => invalidate(queryClient),
	});
}

export function useDeleteDocument() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (id: string) => {
			const res = await documents[":id"].$delete({ param: { id } });
			if (!res.ok) throw await errorOf(res);
		},
		onSuccess: () => invalidate(queryClient),
	});
}

export function useRetryDocument() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (id: string) => {
			const res = await documents[":id"].retry.$post({ param: { id } });
			if (!res.ok) throw await errorOf(res);
		},
		onSuccess: () => invalidate(queryClient),
	});
}

/** Accepts every pending result that is mapped and dated. */
export function useAcceptAll(id: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async () => {
			const res = await documents[":id"].accept.$post({ param: { id } });
			if (!res.ok) throw await errorOf(res);
		},
		onSuccess: () => invalidate(queryClient),
	});
}

export function useUpdateResult() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async ({
			resultId,
			...json
		}: ResultPatch & { resultId: string }) => {
			const res = await documents.results[":resultId"].$patch({
				param: { resultId },
				json,
			});
			if (!res.ok) throw await errorOf(res);
			return res.json();
		},
		onSuccess: () => invalidate(queryClient),
	});
}

export function useDeleteResult() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (resultId: string) => {
			const res = await documents.results[":resultId"].$delete({
				param: { resultId },
			});
			if (!res.ok) throw await errorOf(res);
		},
		onSuccess: () => invalidate(queryClient),
	});
}
