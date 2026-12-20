/** A day's (or a group's) point on a metric's chart. */
export type Row = {
	rolling?: number;
	/** Today's running total: drawn faded, counted nowhere. */
	partial?: boolean;
	t: number;
	value?: number;
	pair?: number;
	/** A pair's day, low to high: the bar between its two dots. */
	range?: [number, number];
	/** A stack's parts: resting under active, for calories. */
	bottom?: number;
	top?: number;
	band?: [number, number];
};

export function avg(values: number[]) {
	return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Rows grouped by `start` (a day, a week, a month), each field averaged;
 *  a group with fewer than `needed` rows is left out. */
export function group(
	rows: Row[],
	start: (d: Date) => Date,
	needed: number,
): Row[] {
	const groups = new Map<number, Row[]>();
	for (const r of rows) {
		const t = start(new Date(r.t)).getTime();
		groups.set(t, [...(groups.get(t) ?? []), r]);
	}
	return [...groups]
		.filter(([, rs]) => rs.length >= needed)
		.map(([t, rs]) => {
			if (rs.length === 1) return { ...rs[0], t } as Row;
			const mean = (k: "value" | "pair" | "bottom" | "top" | "rolling") => {
				const vs = rs.map((r) => r[k]).filter((v): v is number => v != null);
				return vs.length ? avg(vs) : undefined;
			};
			const bands = rs.flatMap((r) => (r.band ? [r.band] : []));
			return {
				t,
				value: mean("value"),
				pair: mean("pair"),
				bottom: mean("bottom"),
				top: mean("top"),
				rolling: mean("rolling"),
				band: bands.length
					? [avg(bands.map((b) => b[0])), avg(bands.map((b) => b[1]))]
					: undefined,
			};
		});
}

/** An empty row after any point followed by more than a group's length of
 *  nothing (`length` days), so the line breaks there. */
export function withGaps(rows: Row[], length: number): Row[] {
	const day = 24 * 60 * 60 * 1000;
	return rows.flatMap((r, i) => {
		const next = rows[i + 1];
		return next && next.t - r.t > length * 1.5 * day
			? [r, { t: r.t + length * day }]
			: [r];
	});
}
