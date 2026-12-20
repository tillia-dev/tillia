import { Link } from "@tanstack/react-router";
import { ChevronRight, Hourglass } from "lucide-react";
import { useMemo, useState } from "react";
import { FlagChip } from "@/components/lab-range";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { outside } from "@/lib/blood-highlights";
import { hrvBand, vsUsual } from "@/lib/home";
import { formatValue } from "@/lib/labs";
import { metrics, toneClass } from "@/lib/metrics";
import { phenoAge } from "@/lib/phenoage";
import { cn } from "@/lib/utils";
import { AgeInputsDialog } from "./age-dialog";
import {
	Big,
	Line1,
	listRow,
	recent,
	stat,
	TileChart,
	Title,
	tile,
} from "./tile";
import type { HomeData } from "./use-home";

export function HrvTile({ d }: { d: HomeData }) {
	const s = stat(d, "hrv");
	const band = hrvBand(d.byEntity);
	const points = useMemo(() => {
		const at = (entity: string) =>
			new Map(
				(d.byEntity.get(entity) ?? []).map((r) => [r.date.getTime(), r.value]),
			);
		const lo = at("hrv_balanced_low");
		const hi = at("hrv_balanced_upper");
		return recent(d.byEntity.get("hrv_last_night_avg"), 30, d.today).map(
			(p) => {
				const l = lo.get(p.t);
				const h = hi.get(p.t);
				return l != null && h != null
					? { ...p, band: [l, h] as [number, number] }
					: p;
			},
		);
	}, [d.byEntity, d.today]);
	if (!s) return null;
	return (
		<Link to="/metric/$metric" params={{ metric: "hrv" }} className="block">
			<Card className={tile}>
				<div className="flex flex-col gap-2 px-5 pt-4 pb-3">
					<Title icon={metrics.hrv.icon} tone={toneClass.heart}>
						Heart Rate Variability
					</Title>
					<Big value={s.display} unit="ms" />
					{band && (
						<Line1>
							{band.state === "within"
								? "In"
								: band.state === "below"
									? "Below"
									: "Above"}{" "}
							your balanced range
						</Line1>
					)}
					<TileChart
						points={points}
						label="Nightly average"
						color="var(--primary)"
						band
						minSpan={24}
					/>
				</div>
			</Card>
		</Link>
	);
}

/** Resting heart rate with the two blood-side numbers that sit beside it. */
export function RestingHeartRateTile({ d }: { d: HomeData }) {
	const rhr = stat(d, "resting-heart-rate");
	const points = useMemo(
		() => recent(d.byEntity.get("resting_heart_rate"), 30, d.today),
		[d.byEntity, d.today],
	);
	if (!rhr) return null;
	return (
		<Link
			to="/metric/$metric"
			params={{ metric: "resting-heart-rate" }}
			className="block"
		>
			<Card className={tile}>
				<div className="flex flex-col gap-2 px-5 pt-4 pb-3">
					<Title
						icon={metrics["resting-heart-rate"].icon}
						tone={toneClass.heart}
					>
						Resting Heart Rate
					</Title>
					<Big value={rhr.display} unit="bpm" />
					{vsUsual(rhr) && <Line1>{vsUsual(rhr)}</Line1>}
					<TileChart
						points={points}
						label="Resting heart rate"
						color="var(--primary)"
						minSpan={12}
					/>
				</div>
			</Card>
		</Link>
	);
}

const list = (xs: string[]) =>
	xs.length < 3
		? xs.join(" and ")
		: `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;

export function AgeAndPressure({
	d,
	className,
}: {
	d: HomeData;
	className?: string;
}) {
	const [open, setOpen] = useState(false);
	const result = useMemo(
		() => phenoAge(d.markers, d.birthDate, d.today),
		[d.markers, d.birthDate, d.today],
	);
	const bp = stat(d, "blood-pressure");
	// The lipid number the Blood results listRows below don't already show.
	const lipid = ["total-hdl-ratio", "non-hdl-cholesterol"]
		.map((k) => d.markers.find((m) => m.key === k))
		.find(Boolean);
	if (d.markersPending)
		return <Skeleton className={cn("h-40 rounded-3xl", className)} />;
	return (
		<>
			<Card className={cn("gap-0 rounded-3xl p-2", className)}>
				<button
					type="button"
					onClick={() => setOpen(true)}
					className={cn(listRow, "w-full text-left")}
				>
					<Hourglass aria-hidden className="size-5 shrink-0 text-primary" />
					<span className="flex min-w-0 flex-1 flex-col">
						<span className="truncate font-medium">
							Biological age estimate
						</span>
						<span className="truncate text-xs text-muted-foreground">
							{result.ok
								? Math.abs(result.delta) < 1
									? "In line with your age"
									: `${Math.round(Math.abs(result.delta))} years ${result.delta < 0 ? "below" : "above"} your age`
								: d.markers.length === 0
									? "Needs a blood test"
									: `Needs ${list(result.needs)}`}
						</span>
					</span>
					<span className="shrink-0 text-xl font-semibold tabular-nums">
						{result.ok ? result.age.toFixed(1) : "–"}{" "}
						<span className="text-sm font-normal text-muted-foreground">
							years
						</span>
					</span>
					<ChevronRight
						aria-hidden
						className="size-4 shrink-0 text-muted-foreground"
					/>
				</button>
				{bp && (
					<Link
						to="/metric/$metric"
						params={{ metric: "blood-pressure" }}
						className={listRow}
					>
						<span className="min-w-0 flex-1 truncate font-medium">
							Blood pressure
						</span>
						<span className="shrink-0 tabular-nums">
							{bp.display}{" "}
							<span className="text-sm text-muted-foreground">mmHg</span>
						</span>
						<ChevronRight
							aria-hidden
							className="size-4 shrink-0 text-muted-foreground"
						/>
					</Link>
				)}
				{lipid && (
					<Link
						to="/records/marker/$key"
						params={{ key: lipid.key }}
						className={listRow}
					>
						<span className="min-w-0 flex-1 truncate font-medium">
							{lipid.name}
						</span>
						<span className="shrink-0 tabular-nums">
							{formatValue(lipid.latest.value, lipid.unit)}
							{lipid.unit && (
								<span className="text-sm text-muted-foreground">
									{" "}
									{lipid.unit}
								</span>
							)}
						</span>
						{outside(lipid) && (
							<FlagChip
								flag={lipid.latest.flag}
								refLow={lipid.refLow}
								refHigh={lipid.refHigh}
							/>
						)}
						<ChevronRight
							aria-hidden
							className="size-4 shrink-0 text-muted-foreground"
						/>
					</Link>
				)}
			</Card>
			<AgeInputsDialog
				open={open}
				onOpenChange={setOpen}
				inputs={result.inputs}
			/>
		</>
	);
}
