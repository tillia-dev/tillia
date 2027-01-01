/**
 * Dates along the shared axis, at whatever zoom: hours, days, Mondays, months
 * or years, each fading into the next, under the larger unit they're in.
 */
import { t } from "@/i18n";
import { type Ctx, write } from "./draw";
import { hourly, past, smooth, type View } from "./engine";
import {
	dateOf,
	monday,
	monthShort,
	monthStart,
	monthYear,
	tag,
	weekdayShort,
	yearOf,
} from "./time";

export function calendar(
	g: Ctx,
	v: View,
	o: {
		color: string;
		/** Where the larger unit and the dates are written, and ticks stand. */
		upper: number;
		lower: number;
		base: number;
		/** The ticks' height, of the tallest it can be. */
		tall: number;
		/** The larger unit never starts further left. */
		inset: number;
		/** Whether there's room for the larger unit there. */
		clear: (x: number, width: number) => boolean;
	},
) {
	const lo = v.at - v.N / v.ppd;
	const hi = v.at + (v.W - v.N) / v.ppd;
	const tick = (d: number, tall: number, a: number) => {
		g.globalAlpha = a;
		g.fillStyle = o.color;
		g.fillRect(Math.round(v.x(d)), o.base - tall * o.tall, 1, tall * o.tall);
	};
	const text = (
		s: string,
		x: number,
		y: number,
		a: number,
		how: {
			bold?: boolean;
			align?: CanvasTextAlign;
			size?: number;
			dim?: boolean;
		} = {},
	) => {
		if (a < 0.03) return;
		g.globalAlpha = a * (how.dim ? 0.55 : 1);
		write(g, s, x, y, {
			color: o.color,
			weight: how.bold ? 600 : 400,
			align: how.align ?? "center",
			size: how.size ?? 12,
			halo: null,
		});
	};

	const hours = hourly(v);
	const days = past(v, "days") * (1 - hours);
	const weeks = past(v, "weeks") * (1 - past(v, "days"));
	const months = past(v, "months") * (1 - past(v, "weeks"));
	const years = 1 - past(v, "months");
	const loDay = Math.floor(lo) - 1;

	if (hours > 0.02)
		for (let d = loDay; d <= hi; d++)
			for (let h = 0; h < 24; h += v.ppd > 300 ? 3 : 6) {
				tick(d + h / 24, h === 0 ? 14 : 6, hours * (h === 0 ? 0.9 : 0.45));
				text(`${h}:00`, v.x(d + h / 24), o.lower, hours, {
					size: 11,
					dim: h !== 0,
				});
			}
	if (days > 0.02) {
		const named = smooth(v.ppd, 36, 46);
		for (let d = loDay; d <= hi; d++) {
			tick(d, monday(d) === d ? 12 : 5, days * 0.6);
			const on = d === v.to;
			const x = v.x(d + 0.5);
			const s = String(dateOf(d));
			const a = days * (on ? 1 : 0.85);
			if (named > 0.5)
				text(
					t("design.axisDay", { weekday: weekdayShort(d), day: s }),
					x,
					o.lower,
					a,
					{ bold: on, dim: d > v.today },
				);
			else
				text(s, x, o.lower, a, {
					bold: on,
					size: on ? 14 : 12,
					dim: d > v.today,
				});
		}
	}
	if (weeks > 0.02)
		for (let d = monday(lo); d <= hi; d += 7) {
			tick(d, 8, weeks * 0.6);
			const near = Math.abs(v.x(d + 0.5) - v.N) < 26;
			if (!near)
				text(String(dateOf(d)), v.x(d + 0.5), o.lower, weeks, {
					dim: d > v.today,
				});
		}
	if (weeks + months > 0.02)
		text(String(dateOf(v.to)), v.N, o.lower, weeks, { bold: true, size: 14 });
	for (let d = monthStart(lo); d <= hi; d = monthStart(d, 1)) {
		const january = new Date(d * 864e5).getUTCMonth() === 0;
		tick(
			d,
			january ? 14 : 9,
			Math.max(months, weeks, days * 0.7) * 0.8 + years * (january ? 0.9 : 0.3),
		);
		if (years > 0.02 && v.ppd * 30 > 13)
			text(
				monthShort(d).charAt(0),
				(v.x(d) + v.x(monthStart(d, 1))) / 2,
				o.lower,
				years,
				{ dim: d > v.today },
			);
		if (months > 0.02)
			text(
				monthShort(d),
				(v.x(d) + v.x(monthStart(d, 1))) / 2,
				o.lower,
				months,
				{
					dim: d > v.today,
				},
			);
	}

	// The larger unit stays at the left while any of it is in view.
	const sticky = (
		starts: number[],
		name: (d: number) => string,
		a: number,
		/** Its name where the full one doesn't fit. */
		short = name,
	) => {
		if (a < 0.03) return;
		const clear = (x: number, w: number) => x > o.inset - 8 && o.clear(x, w);
		starts.forEach((d, i) => {
			const next = starts[i + 1];
			g.font = '600 13px Figtree, "Figtree fallback", system-ui, sans-serif';
			let s = name(d);
			let w = g.measureText(s).width;
			const at = () => {
				const x = Math.max(v.x(d) + 9, o.inset);
				return next === undefined ? x : Math.min(x, v.x(next) - w - 12);
			};
			let x = at();
			if (!clear(x, w)) {
				s = short(d);
				w = g.measureText(s).width;
				x = at();
				if (!clear(x, w)) return;
			}
			text(s, x, o.upper, a, {
				bold: true,
				align: "left",
				size: 13,
				dim: d > v.today,
			});
		});
	};
	const list = (from: number, next: (d: number) => number) => {
		const out: number[] = [];
		for (let d = from; d <= hi; d = next(d)) out.push(d);
		return out;
	};
	const year0 = Math.round(Date.UTC(yearOf(Math.floor(lo)), 0) / 864e5);
	const yearNext = (d: number) =>
		Math.round(Date.UTC(yearOf(d) + 1, 0) / 864e5);
	sticky(
		list(Math.floor(lo), (d) => d + 1),
		(d) => tag(d),
		hours,
	);
	sticky(
		list(monthStart(lo), (d) => monthStart(d, 1)),
		(d) => (v.ppd * 30 > 130 ? monthYear(d) : monthShort(d)),
		Math.max(days, weeks),
		monthShort,
	);
	sticky(
		list(year0, yearNext),
		(d) => String(yearOf(d)),
		Math.max(months, years),
	);
	g.globalAlpha = 1;
}
