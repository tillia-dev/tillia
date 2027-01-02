import { Link } from "@tanstack/react-router";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import {
	Dumbbell,
	FlaskConical,
	Footprints,
	type LucideIcon,
	Moon,
	PersonStanding,
} from "lucide-react";
import type { ReactNode } from "react";
import type { ActivityMetrics } from "@/api/activities.query";
import { t } from "@/i18n";
import { formatHours, formatNumber } from "@/i18n/format";
import { dayLabel } from "@/lib/home";
import { formatSportDistance, SPORTS } from "@/lib/sports";
import type { HomeData } from "./use-home";

/** One thing that happened: a night, a workout, a weigh-in, a blood test. */
export type HomeEvent = {
	id: string;
	/** YYYY-MM-DD. */
	day: string;
	/**
	 * When it happened (ms), to order a day's events. A night counts at the
	 * start of the day it ends, so it sits before that morning's workout.
	 */
	at: number;
	icon: LucideIcon;
	title: string;
	detail: string;
	/** Wraps the row's content in a link to the thing's page. */
	to: (children: ReactNode, className: string) => ReactNode;
};

/** The last `days` days, from what Home already loaded; not sorted. */
export function homeEvents(d: HomeData, days: number): HomeEvent[] {
	const within = (date: Date) => differenceInCalendarDays(d.today, date) < days;
	const key = (date: Date) => format(date, "yyyy-MM-dd");
	const series = (entity: string) => d.byEntity.get(entity) ?? [];
	const out: HomeEvent[] = [];

	const hours = new Map(
		series("sleep_total_hours").map((r) => [key(r.date), r.value]),
	);
	for (const r of series("sleep_score").filter((r) => within(r.date))) {
		const h = hours.get(key(r.date));
		out.push({
			id: `sleep-${key(r.date)}`,
			day: key(r.date),
			at: parseISO(key(r.date)).getTime(),
			icon: Moon,
			title: h
				? t("home.timeline.sleptFor", { duration: formatHours(h) })
				: t("home.timeline.slept"),
			detail: t("home.timeline.sleepScore", { n: Math.round(r.value) }),
			to: (children, className) => (
				<Link
					to="/metric/$metric"
					params={{ metric: "sleep" }}
					className={className}
				>
					{children}
				</Link>
			),
		});
	}

	for (const a of d.activities.filter((a) =>
		within(parseISO(a.startTimeLocal)),
	)) {
		const hr = (
			a.metrics as (ActivityMetrics & { averageHr?: number | null }) | null
		)?.averageHr;
		out.push({
			id: a.id,
			day: a.startTimeLocal.slice(0, 10),
			at: parseISO(a.startTimeLocal).getTime(),
			icon: a.metrics
				? SPORTS[a.metrics.kind].icon
				: a.typeKey.includes("strength")
					? Dumbbell
					: Footprints,
			title: a.name ?? t("home.timeline.workout"),
			detail: [
				a.distanceM
					? a.metrics?.kind === "swimming"
						? formatSportDistance("swimming", a.distanceM)
						: t("home.timeline.km", {
								value: formatNumber(a.distanceM / 1000, 1),
							})
					: null,
				a.durationS
					? t("home.timeline.minutes", { n: Math.round(a.durationS / 60) })
					: null,
				hr ? t("home.timeline.averageHr", { n: Math.round(hr) }) : null,
			]
				.filter(Boolean)
				.join(" · "),
			to: (children, className) => (
				<Link
					to="/exercise/$activityId"
					params={{ activityId: a.id }}
					className={className}
				>
					{children}
				</Link>
			),
		});
	}

	const weight = series("weight");
	weight.forEach((r, i) => {
		if (!within(r.date)) return;
		const before = weight[i - 1];
		const diff = before ? r.value - before.value : null;
		out.push({
			id: `weight-${key(r.date)}`,
			day: key(r.date),
			at: r.date.getTime(),
			icon: PersonStanding,
			title: t("home.timeline.weighed", { value: formatNumber(r.value, 1) }),
			detail:
				before === undefined || diff === null
					? ""
					: Math.abs(diff) < 0.05
						? t("home.timeline.noChange", { day: dayLabel(before.date, true) })
						: t("home.timeline.change", {
								change: `${diff < 0 ? "−" : "+"}${formatNumber(Math.abs(diff), 1)}`,
								day: dayLabel(before.date, true),
							}),
			to: (children, className) => (
				<Link
					to="/metric/$metric"
					params={{ metric: "body-composition" }}
					className={className}
				>
					{children}
				</Link>
			),
		});
	});

	// Blood tests on the day they were taken, once they've been read.
	for (const doc of d.documents) {
		if (doc.kind !== "lab" || !doc.documentDate) continue;
		if (doc.status !== "done" && doc.status !== "needs-review") continue;
		const date = parseISO(doc.documentDate);
		if (!within(date)) continue;
		out.push({
			id: `doc-${doc.id}`,
			day: key(date),
			// Dated, not timed: just after waking, so above that day's night.
			at: date.getTime() + 1,
			icon: FlaskConical,
			title: doc.title,
			detail:
				doc.status === "needs-review"
					? t("home.timeline.toReview")
					: t("home.timeline.results", { n: doc.resultCount }),
			to: (children, className) => (
				<Link
					to="/records/$documentId"
					params={{ documentId: doc.id }}
					className={className}
				>
					{children}
				</Link>
			),
		});
	}
	return out;
}
