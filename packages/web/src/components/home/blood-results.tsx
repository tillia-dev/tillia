import { Link } from "@tanstack/react-router";
import type { Marker } from "@/api/labs.query";
import { FlagChip, RangeBar } from "@/components/lab-range";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { highlights, outside } from "@/lib/blood-highlights";
import { formatValue } from "@/lib/labs";
import type { HomeData } from "./use-home";

/** Outside the lab's range first, then the newest; six rows. */
export function BloodResults({ d }: { d: HomeData }) {
	if (d.markersPending)
		return (
			<Card className="gap-0 rounded-3xl p-2">
				{[0, 1, 2, 3, 4, 5].map((i) => (
					<div key={i} className="flex h-[3.75rem] items-center px-3">
						<Skeleton className="h-5 w-full" />
					</div>
				))}
			</Card>
		);
	if (d.markers.length === 0)
		return (
			<div className="rounded-3xl border p-8 text-sm text-muted-foreground">
				Add a lab report under Documents and its results show up here, each
				against the lab's own range.
			</div>
		);
	const rows = highlights(d.markers, 6);
	return (
		<Card className="gap-0 rounded-3xl p-2">
			{rows.map((m) => (
				<BloodRow key={m.key} m={m} />
			))}
		</Card>
	);
}

export function BloodRow({ m }: { m: Marker }) {
	const chip = outside(m) && (
		<FlagChip flag={m.latest.flag} refLow={m.refLow} refHigh={m.refHigh} />
	);
	return (
		<Link
			to="/records/marker/$key"
			params={{ key: m.key }}
			className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-2xl px-3 py-3 transition-colors hover:bg-muted/50 sm:grid-cols-[minmax(0,1fr)_auto_11rem]"
		>
			{/* On a phone the chip sits by the name, so every value ends at the same edge. */}
			<span className="flex min-w-0 items-center gap-2">
				<span className="truncate font-medium">{m.name}</span>
				<span className="sm:hidden">{chip}</span>
			</span>
			<span className="flex items-center justify-end gap-2">
				<span className="text-right tabular-nums sm:min-w-24">
					{formatValue(m.latest.value, m.unit)}{" "}
					<span className="text-sm text-muted-foreground">{m.unit}</span>
				</span>
				<span className="hidden sm:flex sm:w-[6.75rem]">{chip}</span>
			</span>
			<RangeBar
				value={m.latest.value}
				refLow={m.refLow}
				refHigh={m.refHigh}
				unit={m.unit}
				className="col-span-2 sm:col-span-1"
			/>
		</Link>
	);
}
