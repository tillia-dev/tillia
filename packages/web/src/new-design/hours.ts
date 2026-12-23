/** The detail that only shows up close: nights by stage, the heart by hour. */
import { useQueries, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { SleepNight } from "@/api/sleep.query";
import { trendsOptions } from "@/api/trends.query";
import { client } from "@/lib/hono";
import { useSettled } from "./engine";
import { DAY, dayOf, isoOf, localMoment } from "./time";

export type Night = {
	day: number;
	/** Wall clock, as day numbers with fractions. */
	start: number;
	end: number;
	stages: {
		start: number;
		end: number;
		stage: SleepNight["stages"][number]["stage"];
	}[];
	heart: { at: number; bpm: number }[];
	score: number | null;
	quality: string | null;
	totals: SleepNight["totals"];
};

const nights = new WeakMap<object, Night>();
export function nightOf(n: SleepNight): Night {
	const known = nights.get(n);
	if (known) return known;
	const at = (t: number) => (t + n.localOffsetMs) / DAY;
	const out: Night = {
		day: dayOf(n.date),
		start: at(n.start),
		end: at(n.end),
		stages: n.stages.map((s) => ({
			start: at(s.start),
			end: at(s.end),
			stage: s.stage,
		})),
		heart: n.heartRate.map((p) => ({ at: at(p.time), bpm: p.bpm })),
		score: n.score,
		quality: n.quality,
		totals: n.totals,
	};
	nights.set(n, out);
	return out;
}

/** The same key and answer as useSleepNight, for several nights at once. */
export const nightOptions = (day: number) => ({
	queryKey: ["sleep", isoOf(day)],
	queryFn: async () => {
		const res = await client.api.sleep[":date"].$get({
			param: { date: isoOf(day) },
		});
		if (res.status === 404) return null;
		if (!res.ok) throw new Error(`sleep ${isoOf(day)}: ${res.status}`);
		return res.json();
	},
	staleTime: 60_000,
});

/** The nights in view, once close enough to read them. */
export function useNightsInView(): Night[] {
	const s = useSettled();
	const from = Math.max(s.first, s.left - 1);
	const to = Math.min(s.today, s.right + 1);
	return useQueries({
		queries: s.hours
			? Array.from({ length: Math.max(0, to - from + 1) }, (_, i) =>
					nightOptions(from + i),
				)
			: [],
		combine: (rs) => rs.flatMap((r) => (r.data ? [nightOf(r.data)] : [])),
	});
}

/** The heart rate by the hour around the view. */
export function useHeartHours() {
	const s = useSettled();
	const from = Math.max(s.first, Math.floor((s.left - 2) / 7) * 7);
	const to = Math.min(s.today, Math.ceil((s.right + 2) / 7) * 7);
	const { data } = useQuery({
		...trendsOptions("heart_rate", isoOf(from), isoOf(to)),
		enabled: s.hours,
	});
	return useMemo(
		() =>
			s.hours
				? (data ?? [])
						.filter((p) => p.value != null)
						.map((p) => ({ at: localMoment(p.date) + 1 / 48, bpm: p.value }))
				: [],
		[data, s.hours],
	);
}
