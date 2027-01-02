/** One blood marker as beads on the axis, against the lab's own range. */
import type { Marker } from "@/api/labs.query";
import { t } from "@/i18n";
import {
	type Flag,
	flagInfo,
	formatDelta,
	formatRange,
	formatValue,
	rangeBar,
} from "@/lib/labs";
import { type Ctx, ink, unroll, wedge, write } from "./draw";
import { usePeek, type View } from "./engine";
import { Figure, Lane, type Side } from "./strip";
import { dayMonthShort, dayOf, yearOf } from "./time";

export type Dot = {
	day: number;
	value: number;
	flag: Flag | null;
};

/** Within the range a full bead; outside it a wedge pointing the way out. */
export function dot(g: Ctx, x: number, y: number, flag: Flag | null, r = 5) {
	const c = ink();
	if (flag === "low" || flag === "high") wedge(g, x, y, r + 2, flag === "high");
	else {
		g.beginPath();
		g.arc(x, y, r, 0, Math.PI * 2);
	}
	g.lineWidth = 3;
	g.lineJoin = "round";
	g.strokeStyle = c.paper;
	g.stroke();
	g.fillStyle = flag === "low" || flag === "high" ? c.roof : c.grass;
	g.fill();
}

export function dotsOf(m: Marker): Dot[] {
	return m.points.map((p) => ({
		day: dayOf(p.collectedAt),
		value: p.value,
		flag: flagInfo(p.flag, m.refLow, m.refHigh)?.direction ?? null,
	}));
}

/** The result that stood on a day: the latest one taken by then. */
export const standing = <T extends { day: number }>(dots: T[], day: number) => {
	const i = dots.findLastIndex((d) => d.day <= day);
	return { now: dots[i], before: dots[i - 1] };
};

export function MarkerLane({
	marker: m,
	h,
	tall,
	area,
}: {
	marker: Marker;
	/** The part of the body it speaks to, on the first of each. */
	area?: string | undefined;
	h: number;
	tall: number;
}) {
	const { day } = usePeek();
	const dots = dotsOf(m);
	const { now, before } = standing(dots, day);
	const info = now ? flagInfo(now.flag, m.refLow, m.refHigh) : null;
	const side: Side =
		info?.direction === "low"
			? "below"
			: info?.direction === "high"
				? "above"
				: null;
	const delta =
		now && before ? formatDelta(now.value, before.value, m.unit) : null;
	const verdict = info
		? t("lanes.marker.verdictRange", {
				verdict: info.label,
				range: formatRange(m.refLow, m.refHigh, m.unit),
			})
		: t("lanes.marker.noLabRange");
	return (
		<Lane
			name={m.name}
			unit={area}
			to={`/records/marker/${m.key}`}
			h={h}
			tall={tall}
			className="b-lane-marker"
			draw={(g, v, high) => markerMarks(g, v, high, m, dots)}
			figure={
				<Figure
					value={now ? formatValue(now.value, m.unit) : null}
					unit={now ? (m.unit ?? "") : undefined}
					side={side}
					note={
						now
							? delta && delta.direction !== "same"
								? t("lanes.marker.verdictChange", {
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

function markerMarks(g: Ctx, v: View, high: number, m: Marker, dots: Dot[]) {
	const c = ink();
	const top = 6;
	const tall = high - 12;
	// The range sits at the same height in every lane, so the eye can run
	// down the page and stop at what leaves it.
	const place = (value: number) => rangeBar(value, m.refLow, m.refHigh);
	const band = place(dots[0]?.value ?? 0)?.band;
	const y = (percent: number) => top + tall - (percent / 100) * tall;
	if (band) {
		g.globalAlpha = 0.34;
		g.fillStyle = c.meadow;
		g.fillRect(0, y(band[1]), v.W, y(band[0]) - y(band[1]));
		g.globalAlpha = 1;
	}
	g.save();
	unroll(g, v, high);
	const spots = dots.map((d) => {
		const p = place(d.value);
		return { ...d, x: v.x(d.day + 0.5), y: p ? y(p.dot) : high / 2 };
	});
	g.strokeStyle = c.soft;
	g.lineWidth = 1.5;
	g.beginPath();
	spots.forEach((s, i) => {
		if (i) g.lineTo(s.x, s.y);
		else g.moveTo(s.x, s.y);
	});
	g.stroke();
	spots.forEach((s, i) => {
		dot(g, s.x, s.y, s.flag, 4.5);
		const next = spots[i + 1];
		if (next && next.x - s.x < 54) return;
		// Never across the stem: the label moves to the bead's other side.
		const left = s.x < v.N + 4 && s.x > v.N - 46;
		write(
			g,
			formatValue(s.value, m.unit),
			s.x + (left ? -11 : 11),
			s.y - (s.y > high / 2 ? 9 : -10),
			{ color: c.ink, weight: 600, size: 12, align: left ? "right" : "left" },
		);
	});
	g.restore();
}

export const tested = (d: Dot) => `${dayMonthShort(d.day)} ${yearOf(d.day)}`;
