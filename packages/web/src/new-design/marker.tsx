import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, useRef } from "react";
import { type MarkerHistory, markerOptions } from "@/api/labs.query";
import { t } from "@/i18n";
import { formatDate } from "@/i18n/format";
import {
	type Flag,
	flagInfo,
	formatDelta,
	formatRange,
	formatValue,
} from "@/lib/labs";
import { axis, bounds, Fit, ink, scale, write } from "./draw";
import { thread, usePeek, useThread } from "./engine";
import { MarksLane, SleepLane, TrainLane } from "./lanes";
import { dot, standing } from "./marker-lane";
import { Entry, usePage } from "./page";
import { useActs, useFitness } from "./series";
import { SignalLane } from "./signals";
import { Figure, Group, Lane, Strip } from "./strip";
import { DAY, dateLong, dayMonthShort, dayOf, yearOf } from "./time";

type Point = MarkerHistory["points"][number] & {
	day: number;
	shown: Flag | null;
};

export function MarkerPage({ markerKey }: { markerKey: string }) {
	const { data, isPending, isError, error } = useQuery(
		markerOptions(markerKey),
	);
	usePage("blood", { wide: 560, phone: 540 });
	const { acts } = useActs();
	const { first } = useThread();
	const fitness = useFitness(first);
	const points = useMemo<Point[]>(
		() =>
			(data?.points ?? []).map((p) => ({
				...p,
				day: dayOf(p.collectedAt),
				shown: flagInfo(p.flag, p.refLow, p.refHigh)?.direction ?? null,
			})),
		[data],
	);

	if (isError)
		return (
			<Entry title={t("lanes.marker.loadError")}>
				<p>{error.message}</p>
			</Entry>
		);
	return (
		<>
			<Entry
				over={
					<Link to="/records" search={{ tab: "blood" }} className="b-link">
						{t("lanes.blood.title")}
					</Link>
				}
				title={
					data?.name ?? (isPending ? "\u00a0" : t("lanes.marker.fallbackName"))
				}
			>
				<p>
					{data?.about}{" "}
					{points.length > 0 && (
						<Story points={points} unit={data?.unit ?? ""} />
					)}
				</p>
			</Entry>
			<Strip
				averaged={false}
				label={data?.name ?? t("lanes.marker.fallbackName")}
			>
				{points.length > 0 ? (
					<Hero points={points} unit={data?.unit ?? ""} />
				) : (
					!isPending && <p className="b-empty">{t("lanes.marker.empty")}</p>
				)}
				<Group>{t("lanes.marker.sameMonths")}</Group>
				<MarksLane h={38} tall={56} />
				<TrainLane h={58} tall={76} acts={acts} fitness={fitness} />
				<SignalLane
					type="resting_heart_rate"
					name={t("lanes.restingHeartRate")}
					h={56}
					tall={70}
				/>
				<SleepLane h={62} tall={80} to="/metric/sleep" />
			</Strip>
			{points.length > 0 && (
				<Readings points={points} unit={data?.unit ?? ""} />
			)}
			{data && data.excluded.length > 0 && (
				<section className="b-list-page">
					<h2>{t("lanes.marker.otherUnit")}</h2>
					<ul className="b-plain">
						{data.excluded.map((p, i) => (
							<li key={`${p.documentId}-${i}`}>
								<Link
									to="/records/$documentId"
									params={{ documentId: p.documentId }}
									className="b-link"
								>
									{dateLong(dayOf(p.collectedAt))}
								</Link>{" "}
								{formatValue(p.value, p.unit)}{" "}
								{p.unit ?? t("lanes.marker.noUnit")}
							</li>
						))}
					</ul>
				</section>
			)}
		</>
	);
}

/** From the first test to the one standing now, in one line. */
function Story({ points, unit }: { points: Point[]; unit: string }) {
	const { day } = useThread();
	const { now } = standing(points, day);
	const first = points[0];
	if (!now || !first) return null;
	if (now === first)
		return t("lanes.marker.firstTested", { date: dateLong(now.day) });
	return t("lanes.marker.story", {
		first: formatValue(first.value, unit),
		month: formatDate(first.day * DAY, "monthYear", { utc: true }),
		latest: formatValue(now.value, unit),
		unit,
		date: dateLong(now.day),
	});
}

function Hero({ points, unit }: { points: Point[]; unit: string }) {
	const fit = useRef(new Fit());
	const { day } = usePeek();
	const { now, before } = standing(points, day);
	const delta = now
		? formatDelta(now.value, before?.value ?? null, unit)
		: null;
	const info = now ? flagInfo(now.flag, now.refLow, now.refHigh) : null;
	const verdict = info?.label ?? t("lanes.marker.noLabRange");
	return (
		<Lane
			name={<span>{unit}</span>}
			h={210}
			tall={300}
			className="b-lane-hero"
			draw={(g, v, high) => {
				const c = ink();
				const last = points.at(-1);
				const { refLow, refHigh } = last ?? { refLow: null, refHigh: null };
				const values = points.map((p) => p.value);
				let min = Math.min(...values);
				let max = Math.max(...values);
				// The nearest limit is always in view; the far one only when it
				// wouldn't flatten the readings.
				const size = Math.max(max - min, Math.abs(max) * 0.4);
				if (refLow !== null && (min - refLow < size * 2 || min < refLow))
					min = Math.min(min, refLow);
				if (refLow !== null && max < refLow) max = refLow * 1.2;
				if (refHigh !== null && (refHigh - max < size * 2 || max > refHigh))
					max = Math.max(max, refHigh);
				const b = bounds(min, max, 0, 5);
				fit.current.to(b.lo, b.hi, b.ticks);
				const top = 40;
				const bottom = high - 24;
				const y = scale(fit.current, top, bottom);
				if (refLow !== null || refHigh !== null) {
					const a = refHigh === null || refHigh > b.hi ? top - 14 : y(refHigh);
					const z = refLow === null || refLow < b.lo ? bottom + 10 : y(refLow);
					g.globalAlpha = 0.36;
					g.fillStyle = c.meadow;
					g.fillRect(0, a, v.W, z - a);
					g.globalAlpha = 1;
					const open = refHigh !== null && refHigh > b.hi;
					write(
						g,
						t(open ? "lanes.marker.labRangeOpen" : "lanes.marker.labRange", {
							range: formatRange(refLow, refHigh, unit),
						}),
						v.W < 500 ? 16 : 40,
						Math.min(z - 12, Math.max(a + 12, z - 12)),
						{ color: c.grass, weight: 600, size: 12, halo: null },
					);
				}
				axis(g, v, fit.current, y, (n) => formatValue(n, unit), {
					rules: true,
				});
				const spots = points.map((p) => ({
					...p,
					x: v.x(p.day + 0.5),
					y: y(p.value),
				}));
				g.strokeStyle = c.ink;
				g.lineWidth = 2;
				g.beginPath();
				spots.forEach((p, i) => {
					if (i) g.lineTo(p.x, p.y);
					else g.moveTo(p.x, p.y);
				});
				g.stroke();
				for (const p of spots) {
					const on = standing(points, v.to).now?.day === p.day;
					dot(g, p.x, p.y, p.shown, on ? 8 : 6);
					write(g, formatValue(p.value, unit), p.x, p.y - 21, {
						align: "center",
						color: c.ink,
						weight: 600,
						size: on ? 18 : 15,
					});
					write(g, dayMonthShort(p.day), p.x, p.y + 20, {
						align: "center",
						size: 12,
					});
				}
			}}
			figure={
				<Figure
					big
					value={now ? formatValue(now.value, unit) : null}
					unit={now ? unit : undefined}
					side={
						info?.direction === "low"
							? "below"
							: info?.direction === "high"
								? "above"
								: null
					}
					note={
						now
							? delta
								? t("lanes.marker.verdictChangeBefore", {
										verdict,
										change: delta.text,
									})
								: verdict
							: t("lanes.marker.notTested")
					}
				/>
			}
		/>
	);
}

function Readings({ points, unit }: { points: Point[]; unit: string }) {
	const { day } = useThread();
	const on = standing(points, day).now;
	return (
		<section className="b-list-page">
			<h2>{t("lanes.marker.eachTest")}</h2>
			<div className="b-scroll">
				<table className="b-table">
					<thead>
						<tr>
							<th>{t("lanes.marker.date")}</th>
							<th>{t("lanes.marker.value")}</th>
							<th>{t("lanes.marker.range")}</th>
							<th className="b-not-phone">{t("lanes.marker.asPrinted")}</th>
							<th>{t("lanes.marker.report")}</th>
						</tr>
					</thead>
					<tbody>
						{points.toReversed().map((p) => (
							<tr
								key={`${p.documentId}-${p.collectedAt}`}
								data-on={p === on || undefined}
								onPointerEnter={() => thread.setHover(p.day)}
								onPointerLeave={() => thread.setHover(null)}
							>
								<td>
									<button
										type="button"
										className="b-link"
										onClick={() => thread.go(p.day, 200)}
									>
										{dayMonthShort(p.day)} {yearOf(p.day)}
									</button>
								</td>
								<td>
									<strong>{formatValue(p.value, unit)}</strong> {unit}
								</td>
								<td>
									{flagInfo(p.flag, p.refLow, p.refHigh)?.label ??
										t("lanes.marker.nonePrinted")}{" "}
									<span className="b-quiet">
										{formatRange(p.refLow, p.refHigh, unit)}
									</span>
								</td>
								<td className="b-not-phone b-quiet">
									{p.originalUnit !== null && p.originalUnit !== unit
										? `${formatValue(p.originalValue, p.originalUnit)} ${p.originalUnit}`
										: p.label}
								</td>
								<td>
									<Link
										to="/records/$documentId"
										params={{ documentId: p.documentId }}
										className="b-link"
									>
										{t("lanes.marker.open")}
									</Link>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</section>
	);
}
