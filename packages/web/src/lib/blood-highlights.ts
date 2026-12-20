// Which blood markers Home highlights, and in what order.
import type { Marker } from "@/api/labs.query";

export const outside = (m: Marker) =>
	m.latest.flag === "low" || m.latest.flag === "high";

/** How far the latest moved from the one before, as a fraction; null with one result. */
export const moved = (m: Marker) =>
	m.previous === null || m.previous === 0
		? null
		: Math.abs(m.latest.value - m.previous) / Math.abs(m.previous);

// What to fill the last rows of Highlights with: the markers people ask about.
const FAMILIAR = [
	"ldl-cholesterol",
	"hdl-cholesterol",
	"triglycerides",
	"glucose",
	"hba1c",
	"crp",
	"vitamin-d",
	"ferritin",
	"tsh",
	"hemoglobin",
	"vitamin-b12",
];

/**
 * Highlights: outside the lab's range first, then what moved most since the
 * last test (10% or more), then the familiar ones. Never more than `n`.
 */
export function highlights(markers: Marker[], n: number): Marker[] {
	const picked: Marker[] = markers.filter(outside);
	const has = (m: Marker) => picked.some((p) => p.key === m.key);
	const movers = markers
		.filter((m) => !has(m) && (moved(m) ?? 0) >= 0.1)
		.sort((a, b) => (moved(b) ?? 0) - (moved(a) ?? 0));
	picked.push(...movers);
	for (const key of FAMILIAR) {
		const m = markers.find((x) => x.key === key);
		if (m && !has(m)) picked.push(m);
	}
	return picked.slice(0, n);
}
