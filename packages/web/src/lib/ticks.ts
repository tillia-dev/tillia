/**
 * Round bounds and evenly spaced ticks around [min, max]: steps of 1, 2, 2.5
 * or 5 times a power of ten (no 2.5 itself), so axes read 60/70/80, never 62/70/78/91. Data
 * that never goes below zero keeps an axis that doesn't either.
 */
export function niceTicks(dataMin: number, dataMax: number, count = 4) {
	if (!Number.isFinite(dataMin) || !Number.isFinite(dataMax)) return undefined;
	let [min, max] = [dataMin, dataMax];
	if (min === max) {
		const pad = Math.max(Math.abs(min) * 0.1, 1);
		[min, max] = [Math.max(min - pad, min >= 0 ? 0 : -Infinity), max + pad];
	}
	const raw = (max - min) / (count - 1);
	const magnitude = 10 ** Math.floor(Math.log10(raw));
	// No 2.5 among single units: whole-number readings (bpm, years) would get
	// 42.5 and 47.5 ticks. 25 and 0.25 are fine.
	const multiples = magnitude === 1 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
	const step =
		multiples.map((m) => m * magnitude).find((s) => s >= raw) ?? 10 * magnitude;
	const lo = Math.floor(min / step) * step;
	const hi = Math.ceil(max / step) * step;
	const ticks: number[] = [];
	for (let t = lo; t <= hi + step / 2; t += step) {
		// Floating point: 0.1 * 3 is 0.30000000000000004.
		ticks.push(Number(t.toPrecision(12)));
	}
	return { domain: [lo, hi] as [number, number], ticks };
}
