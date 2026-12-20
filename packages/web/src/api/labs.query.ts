import { queryOptions } from "@tanstack/react-query";
import type { InferResponseType } from "hono/client";
import { errorOf } from "@/api/documents.query";
import { client } from "@/lib/hono";

const labs = client.api.labs;

export type Marker = InferResponseType<typeof labs.markers.$get, 200>[number];
export type CatalogueEntry = InferResponseType<
	typeof labs.catalogue.$get,
	200
>[number];
export type MarkerHistory = InferResponseType<
	(typeof labs.markers)[":key"]["$get"],
	200
>;

/** The markers a result can be mapped to: rarely changes. */
export const catalogueOptions = queryOptions({
	queryKey: ["labs", "catalogue"],
	queryFn: async () => {
		const res = await labs.catalogue.$get();
		if (!res.ok) throw await errorOf(res);
		return res.json();
	},
	staleTime: 60 * 60 * 1000,
});

/** Each marker with accepted results, flagged ones first. */
export const markersOptions = queryOptions({
	queryKey: ["labs", "markers"],
	queryFn: async () => {
		const res = await labs.markers.$get();
		if (!res.ok) throw await errorOf(res);
		return res.json();
	},
});

export function markerOptions(key: string) {
	return queryOptions({
		queryKey: ["labs", "marker", key],
		queryFn: async () => {
			const res = await labs.markers[":key"].$get({ param: { key } });
			if (!res.ok) throw await errorOf(res);
			return res.json();
		},
	});
}

export const labsSummaryOptions = queryOptions({
	queryKey: ["labs", "summary"],
	queryFn: async () => {
		const res = await labs.summary.$get();
		if (!res.ok) throw await errorOf(res);
		return res.json();
	},
	staleTime: 60 * 1000,
});
