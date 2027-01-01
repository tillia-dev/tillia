import { Link } from "@tanstack/react-router";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import type { Marker } from "@/api/labs.query";
import { FlagChip, RangeBar, Sparkline } from "@/components/lab-range";
import { t } from "@/i18n";
import { dateLabel } from "@/lib/documents";
import { formatDelta, formatValue } from "@/lib/labs";

/** A blood marker's latest value, its lab range and its trend: Blood tests
 *  and All data's Blood area. Opens the marker's page. */
export function MarkerCard({ marker }: { marker: Marker }) {
	const { latest } = marker;
	const delta = formatDelta(latest.value, marker.previous, marker.unit);
	const Arrow =
		delta?.direction === "up"
			? ArrowUpRight
			: delta?.direction === "down"
				? ArrowDownRight
				: ArrowRight;
	return (
		<Link
			to="/records/marker/$key"
			params={{ key: marker.key }}
			className="flex flex-col gap-3 rounded-3xl bg-card p-5 ring-1 ring-foreground/10 transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
		>
			<div className="flex items-start justify-between gap-2">
				<span className="font-medium">{marker.name}</span>
				<FlagChip
					flag={latest.flag}
					refLow={marker.refLow}
					refHigh={marker.refHigh}
				/>
			</div>
			<div className="flex items-end justify-between gap-3">
				<div className="flex flex-col">
					<span className="text-3xl font-semibold tabular-nums leading-none">
						{formatValue(latest.value, marker.unit)}
						{marker.unit && (
							<span className="ml-1 text-sm font-normal text-muted-foreground">
								{marker.unit}
							</span>
						)}
					</span>
					<span className="mt-1 text-xs text-muted-foreground tabular-nums">
						{latest.collectedAt
							? dateLabel(latest.collectedAt)
							: t("records.noDate")}
						{delta && (
							<span className="ml-2 inline-flex items-center gap-0.5">
								<Arrow aria-hidden className="size-3" />
								<span className="sr-only">
									{t("records.range.sinceBefore")}
								</span>
								{delta.text}
							</span>
						)}
					</span>
				</div>
				<Sparkline
					values={marker.points.map((p) => p.value)}
					className="w-24 shrink-0"
				/>
			</div>
			<RangeBar
				value={latest.value}
				refLow={marker.refLow}
				refHigh={marker.refHigh}
				unit={marker.unit}
			/>
		</Link>
	);
}
