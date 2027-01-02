import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { type CycleDay, cycleOptions } from "@/api/cycle.query";
import { type Messages, t } from "@/i18n";
import { thread } from "./engine";
import { Series, useIsFemale } from "./series";
import { dayOf } from "./time";

export type Cycle = {
	start: number;
	/** The day after its last: the current one runs to its expected end, and on
	 *  through today when that has passed. */
	end: number;
	length: number | null;
	period: number;
	ovulation: number | null;
	/** Read from logs, or still a prediction. */
	confirmed: boolean;
	fertile: [number, number] | null;
	coverline: number | null;
	current: boolean;
};

export type CycleView = {
	cycles: Cycle[];
	days: Map<number, CycleDay>;
	temperature: Series;
	next: number | null;
	averageLength: number | null;
	raw: Awaited<ReturnType<NonNullable<typeof cycleOptions.queryFn>>>;
};

/** Her cycles in day numbers; undefined while loading or when not tracked. */
export function useCycles(): CycleView | undefined {
	const female = useIsFemale();
	const { data } = useQuery({ ...cycleOptions, enabled: female });
	const { today } = thread;
	return useMemo(() => {
		if (!data) return undefined;
		const { current } = data;
		const cycles = data.cycles.map((c): Cycle => {
			const start = dayOf(c.start);
			const now = current?.start === c.start ? current : null;
			const ovulation = c.ovulation
				? dayOf(c.ovulation)
				: now
					? dayOf(now.predictedOvulation)
					: null;
			return {
				start,
				end: now
					? Math.max(dayOf(now.nextPeriod), today + 1)
					: c.end
						? dayOf(c.end) + 1
						: start + (c.length ?? data.averageLength),
				length: c.length,
				period: c.periodDays,
				ovulation,
				confirmed: Boolean(c.ovulation),
				// The server's own window for this cycle; past ones follow the same
				// rule, five days before ovulation to the day after.
				fertile: now
					? [dayOf(now.fertileWindow.start), dayOf(now.fertileWindow.end)]
					: ovulation === null
						? null
						: [ovulation - 5, ovulation + 1],
				coverline: c.coverlineC,
				current: now !== null,
			};
		});
		return {
			cycles,
			days: new Map(data.days.map((d) => [dayOf(d.date), d])),
			temperature: new Series(
				data.days.flatMap((d) =>
					d.temperatureC === null
						? []
						: [[dayOf(d.date), d.temperatureC] as const],
				),
			),
			next: current ? dayOf(current.nextPeriod) : null,
			averageLength: data.averageLength,
			raw: data,
		};
	}, [data, today]);
}

export const cycleOn = (view: CycleView | undefined, day: number) =>
	view?.cycles.find((c) => day >= c.start && day < c.end);

/** Where a day falls in its cycle, in plain words. */
export function phaseOn(view: CycleView | undefined, day: number) {
	const c = cycleOn(view, day);
	if (!c) return null;
	const n = day - c.start + 1;
	const flow = view?.days.get(day)?.flow;
	const period =
		flow === "light" || flow === "medium" || flow === "heavy" || n <= c.period;
	const phase: keyof Messages["lanes"]["phases"] = period
		? "period"
		: c.ovulation === day
			? c.confirmed
				? "ovulation"
				: "ovulationExpected"
			: c.fertile && day >= c.fertile[0] && day <= c.fertile[1]
				? "fertile"
				: c.ovulation === null
					? "underWay"
					: day < c.ovulation
						? "beforeOvulation"
						: "afterOvulation";
	// `name` stands on its own; inside a sentence it's `phasesInline`.
	return { day: n, phase, name: t(`lanes.phases.${phase}`), cycle: c };
}
