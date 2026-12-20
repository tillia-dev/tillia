import { type QueryOptions, queryOptions } from "@tanstack/react-query";
import { client } from "@/lib/hono";

export type TrendPoint = {
	date: string;
	label: string;
	unit: string;
	value: number;
};

export type UseTrendsReturn = Awaited<ReturnType<typeof fn>>;
type Options = QueryOptions<UseTrendsReturn>;

async function fn(entity: string, startDate?: string, endDate?: string) {
	const query: Record<string, string> = {};
	if (startDate) query.startDate = startDate;
	if (endDate) query.endDate = endDate;

	const res = await client.api.trends[`:entity`].$get({
		param: { entity },
		...(Object.keys(query).length > 0 ? { query } : {}),
	});

	if (res.ok) {
		return res.json() as Promise<TrendPoint[]>;
	}

	return [];
}

export function trendsOptions(
	entity: string,
	startDate?: string,
	endDate?: string,
	options: Options = {},
) {
	return queryOptions({
		queryKey: ["trends", entity, startDate, endDate],
		queryFn: () => fn(entity, startDate, endDate),
		staleTime: 10 * 1000,
		...options,
	});
}

/** One observation type the member has: a card on All data. */
export type DataType = {
	type: string;
	source: "garmin" | "withings" | "whoop";
	label: string;
	unit: string | null;
	count: number;
	first: string | null;
	last: string | null;
	/** Worked out from runs, not stored as such. */
	inferred: boolean;
};

export const typesOptions = queryOptions({
	queryKey: ["trends", "types"],
	queryFn: async () => {
		const res = await client.api.trends.$get();
		return res.ok ? ((await res.json()) as DataType[]) : [];
	},
	staleTime: 60 * 1000,
});
