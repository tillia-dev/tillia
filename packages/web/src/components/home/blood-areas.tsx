import { useState } from "react";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { type AreaStatus, bloodAreas } from "@/lib/blood-areas";
import { cn } from "@/lib/utils";
import { BloodRow } from "./blood-results";
import type { HomeData } from "./use-home";

/** Each body area's latest results as "n of m in range"; tap one for its markers. */
export function BloodAreas({ d }: { d: HomeData }) {
	const [open, setOpen] = useState<string | null>(null);
	if (d.markersPending || d.markers.length === 0) return null;
	const areas = bloodAreas(d.markers);
	const current = areas.find((a) => a.key === open);
	return (
		<div className="flex flex-col gap-3">
			<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
				{areas.map((a) => (
					<AreaTile
						key={a.key}
						a={a}
						open={a.key === open}
						onClick={() => setOpen(a.key === open ? null : a.key)}
					/>
				))}
			</div>
			{current && (
				<Card className="gap-0 rounded-3xl p-2">
					{current.markers.map((m) => (
						<BloodRow key={m.key} m={m} />
					))}
					{current.stale.length > 0 && (
						<p className="px-3 py-3 text-sm text-muted-foreground">
							{t("home.bloodAreas.stale", {
								names: current.stale.map((m) => m.name).join(", "),
							})}
						</p>
					)}
				</Card>
			)}
		</div>
	);
}

function AreaTile({
	a,
	open,
	onClick,
}: {
	a: AreaStatus;
	open: boolean;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			aria-expanded={open}
			className={cn(
				"flex flex-col gap-1 rounded-3xl border p-4 text-left transition-colors hover:bg-muted/50",
				open && "bg-muted/50",
			)}
		>
			<span className="flex items-center gap-2 font-medium">
				<span
					aria-hidden
					className={cn(
						"size-2 shrink-0 rounded-full",
						a.tone === "good" && "bg-good",
						a.tone === "warn" && "bg-warn",
						a.tone === "none" && "bg-muted-foreground/40",
					)}
				/>
				<span className="truncate">{a.title}</span>
			</span>
			<span className="text-sm text-muted-foreground tabular-nums">
				{a.ranged > 0
					? t("home.bloodAreas.inRange", { n: a.inRange, total: a.ranged })
					: a.markers.length > 0
						? t("home.bloodAreas.noRange")
						: t("home.bloodAreas.notRecent")}
			</span>
		</button>
	);
}
