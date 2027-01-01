/**
 * A signal as the thread draws it: one value per day, summed up by week and
 * by month for when the days are too thin to see. Everything comes from the
 * app's own queries; nothing here makes a value up.
 */
import { useQueries, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
	type Activity,
	type ActivityKind,
	activitiesOptions,
	fitnessOptions,
} from "@/api/activities.query";
import { meOptions } from "@/api/me.query";
import {
	type TrendPoint,
	trendsOptions,
	typesOptions,
} from "@/api/trends.query";
import { t } from "@/i18n";
import { thread } from "./engine";
import {
	dayOf,
	isoOf,
	localMoment,
	momentOf,
	monday,
	monthStart,
} from "./time";

/** A day, week or month: [start, end) and what was in it. */
export type Bin = {
	start: number;
	end: number;
	n: number;
	sum: number;
	mean: number;
	min: number;
	max: number;
};
export type Level = "day" | "week" | "month";
export const LEVELS: Level[] = ["day", "week", "month"];

export type Usual = { lo: number; hi: number } | null;

/** The span the usual range is read from, and how many readings it needs. */
export const USUAL_DAYS = 60;
const USUAL_NEEDS = 14;

export class Series {
	readonly first: number;
	readonly last: number;
	private values: Float64Array;
	private binned = new Map<Level, Bin[]>();
	private usuals = new Map<number, Usual>();
	/** Days with a reading. */
	readonly count: number;

	/** `running`: a total that builds up through the day, like steps. */
	constructor(
		points: Iterable<readonly [number, number]>,
		private running = false,
	) {
		// A day read more than once is the average of its readings.
		const days = new Map<number, { sum: number; n: number }>();
		for (const [d, v] of points) {
			const day = days.get(d) ?? { sum: 0, n: 0 };
			days.set(d, { sum: day.sum + v, n: day.n + 1 });
		}
		const all = [...days]
			.map(([d, { sum, n }]) => [d, sum / n] as const)
			.sort((a, b) => a[0] - b[0]);
		this.count = all.length;
		this.first = all[0]?.[0] ?? 0;
		this.last = all.at(-1)?.[0] ?? -1;
		this.values = new Float64Array(this.last - this.first + 1).fill(Number.NaN);
		for (const [d, v] of all) this.values[d - this.first] = v;
	}

	/** Today's total so far: shown, but compared and averaged with nothing. */
	open(day: number) {
		return this.running && day === thread.today;
	}
	/** The day's value; undefined when nothing was measured. */
	at(day: number): number | undefined {
		const v = this.values[day - this.first];
		return v === undefined || Number.isNaN(v) ? undefined : v;
	}
	/** The latest reading on or before a day, up to `within` days old. */
	latest(day: number, within = 0): { day: number; value: number } | null {
		for (let d = Math.min(day, this.last); d >= day - within; d--) {
			const v = this.at(d);
			if (v !== undefined) return { day: d, value: v };
		}
		return null;
	}
	over(from: number, to: number): Bin | null {
		let n = 0;
		let sum = 0;
		let min = Number.POSITIVE_INFINITY;
		let max = Number.NEGATIVE_INFINITY;
		for (
			let d = Math.max(from, this.first);
			d <= Math.min(to, this.last);
			d++
		) {
			const v = this.at(d);
			if (v === undefined || (from !== to && this.open(d))) continue;
			n++;
			sum += v;
			if (v < min) min = v;
			if (v > max) max = v;
		}
		return n
			? { start: from, end: to + 1, n, sum, mean: sum / n, min, max }
			: null;
	}
	/** Every value in a stretch, for counting how they are spread. */
	list(from: number, to: number) {
		const out: number[] = [];
		for (
			let d = Math.max(from, this.first);
			d <= Math.min(to, this.last);
			d++
		) {
			const v = this.at(d);
			if (v !== undefined && !this.open(d)) out.push(v);
		}
		return out;
	}
	/**
	 * Where the middle eight in ten readings of the 60 days before sat. The
	 * day itself is left out: it's what is being compared.
	 */
	usual(day: number): Usual {
		const known = this.usuals.get(day);
		if (known !== undefined) return known;
		const all = this.list(day - USUAL_DAYS, day - 1).sort((a, b) => a - b);
		const pick = (q: number) => {
			const i = (all.length - 1) * q;
			const lo = all[Math.floor(i)] ?? 0;
			return lo + ((all[Math.ceil(i)] ?? lo) - lo) * (i % 1);
		};
		const out =
			all.length < USUAL_NEEDS ? null : { lo: pick(0.1), hi: pick(0.9) };
		this.usuals.set(day, out);
		return out;
	}
	bins(level: Level): Bin[] {
		const known = this.binned.get(level);
		if (known) return known;
		const out: Bin[] = [];
		let d = this.first;
		while (d <= this.last) {
			const [start, end] = binAt(d, level);
			const b = this.over(Math.max(start, this.first), end - 1);
			if (b) out.push({ ...b, start, end });
			d = end;
		}
		this.binned.set(level, out);
		return out;
	}
}

export function binAt(day: number, level: Level): [number, number] {
	if (level === "day") return [day, day + 1];
	if (level === "week") {
		const m = monday(day);
		return [m, m + 7];
	}
	return [monthStart(day), monthStart(day, 1)];
}

/** One Series per response, however many lanes draw it. */
const made = new WeakMap<object, Series>();
function seriesOf(type: string, points: TrendPoint[]) {
	const known = made.get(points);
	if (known) return known;
	// The heart rate comes by the hour, as instants; the rest by the day.
	const day =
		type === "heart_rate"
			? (iso: string) => Math.floor(localMoment(iso))
			: dayOf;
	const s = new Series(
		points
			.filter((p) => p.value != null)
			.map((p) => [day(p.date), p.value] as const),
		/^(calories_total|steps|intensity_minutes)/.test(type),
	);
	made.set(points, s);
	return s;
}

/** The types stored, and each one's whole history as a Series. */
export function useTypes() {
	const { data = [], isPending, isError } = useQuery(typesOptions);
	return { types: data, isPending, isError };
}

/** Whole histories by type; `undefined` while loading, null if never measured. */
export function useSignals<K extends string>(
	entities: readonly K[],
): Record<K, Series | null | undefined> {
	const { types, isPending } = useTypes();
	// One row per source: the history starts with the earliest of them.
	const wanted = entities.map((e) => {
		const rows = types.filter((t) => t.type === e);
		return rows.length > 0
			? { first: rows.flatMap((t) => t.first ?? []).sort()[0] }
			: undefined;
	});
	const results = useQueries({
		queries: wanted.map((t, i) => ({
			...trendsOptions(
				entities[i] ?? "",
				t?.first?.slice(0, 10) ?? undefined,
				isoOf(thread.today),
			),
			enabled: t !== undefined,
			staleTime: 60_000,
		})),
	});
	return Object.fromEntries(
		entities.map((e, i) => {
			const data = results[i]?.data;
			return [
				e,
				data ? seriesOf(e, data) : isPending || wanted[i] ? undefined : null,
			];
		}),
	) as Record<K, Series | null | undefined>;
}

/* Activities */

export type Act = {
	id: string;
	day: number;
	/** When it began and how long it took, in days. */
	start: number;
	length: number;
	kind: ActivityKind;
	hours: number;
	km: number;
	climb: number;
	load: number | null;
	hr: number | null;
	name: string;
	raw: Activity;
};

const NONE: Activity[] = [];
const acts = new WeakMap<object, Act>();
function actOf(a: Activity): Act {
	const known = acts.get(a);
	if (known) return known;
	const start = momentOf(a.startTimeLocal);
	const m = a.metrics;
	const out: Act = {
		id: a.id,
		day: Math.floor(start),
		start,
		length: (a.durationS ?? 0) / 86_400,
		kind: m?.kind ?? "other",
		hours: (a.durationS ?? 0) / 3600,
		km: (a.distanceM ?? 0) / 1000,
		climb: m && "elevationGainM" in m ? (m.elevationGainM ?? 0) : 0,
		load:
			m && "activityTrainingLoad" in m
				? (m.activityTrainingLoad ?? null)
				: null,
		hr: m && "averageHr" in m ? (m.averageHr ?? null) : null,
		// Kept for good, so read when it's shown: the language may change.
		get name() {
			return a.name ?? t("design.activity");
		},
		raw: a,
	};
	acts.set(a, out);
	return out;
}

const PAGE = 1000;
/** Every activity, oldest first. */
export function useActs() {
	const head = useQuery({ ...activitiesOptions(PAGE), staleTime: 60_000 });
	const total = head.data?.total ?? 0;
	const rest = useQueries({
		queries: Array.from(
			{ length: Math.max(0, Math.ceil(total / PAGE) - 1) },
			(_, i) => ({
				...activitiesOptions(PAGE, (i + 1) * PAGE),
				staleTime: 60_000,
			}),
		),
		combine: (rs) => rs.map((r) => r.data?.activities),
	});
	const first = head.data?.activities;
	const list = useMemo(
		() =>
			[first ?? NONE, ...rest.map((r) => r ?? NONE)]
				.flat()
				.map(actOf)
				.sort((a, b) => a.start - b.start),
		[first, rest],
	);
	return {
		acts: list,
		isPending: head.isPending,
		isError: head.isError,
		total,
	};
}

/** The activities in from..to, both days included. */
export const actsIn = (all: Act[], from: number, to: number) =>
	all.filter((a) => a.day >= from && a.day <= to);

const actSeries = new WeakMap<Act[], Map<string, Series>>();
/** A daily total over some sports: hours, km, load. Rest days are zero. */
export function totals(
	all: Act[],
	what: "hours" | "km" | "climb" | "load" | "count",
	kinds?: ActivityKind[],
) {
	const key = `${thread.today}:${what}:${kinds?.join() ?? "all"}`;
	const map = actSeries.get(all) ?? new Map<string, Series>();
	actSeries.set(all, map);
	const known = map.get(key);
	if (known) return known;
	const days = new Map<number, number>();
	const start = all[0]?.day;
	if (start !== undefined)
		for (let d = start; d <= thread.today; d++) days.set(d, 0);
	for (const a of all) {
		if (kinds && !kinds.includes(a.kind)) continue;
		days.set(
			a.day,
			(days.get(a.day) ?? 0) + (what === "count" ? 1 : (a[what] ?? 0)),
		);
	}
	const s = new Series(days);
	map.set(key, s);
	return s;
}

/* Fitness, fatigue and form: the API answers a year at a time. */

export type Fitness = {
	fitness: Series;
	fatigue: Series;
	form: Series;
	load: Series;
	/** Before this day the numbers are still warming up. */
	settledOn: number | null;
};

export function useFitness(first: number): Fitness | undefined {
	const years = Math.max(1, Math.ceil((thread.today - first + 1) / 365));
	const results = useQueries({
		queries: Array.from({ length: years }, (_, i) => ({
			...fitnessOptions(isoOf(thread.today - i * 365)),
			staleTime: 60_000,
		})),
		combine: (rs) => rs.map((r) => r.data),
	});
	return useMemo(() => {
		const got = results.filter((r) => r !== undefined);
		if (!got[0]) return undefined;
		const days = got.flatMap((r) => r.days);
		const of = (k: "fitness" | "fatigue" | "form" | "load") =>
			new Series(days.map((d) => [dayOf(d.date), d[k]] as const));
		const settled = got[0].settledOn;
		return {
			fitness: of("fitness"),
			fatigue: of("fatigue"),
			form: of("form"),
			load: of("load"),
			settledOn: settled ? dayOf(settled) : null,
		};
	}, [results]);
}

export function useIsFemale() {
	const { data } = useQuery(meOptions);
	return data?.sex === "female";
}
