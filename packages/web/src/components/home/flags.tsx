import { Dumbbell, HeartPulse } from "lucide-react";
import { FlagPill } from "@/components/lab-range";
import { Card } from "@/components/ui/card";
import { flagWords } from "@/lib/home";
import type { HomeData } from "./use-home";

/** Early-warning flags against your own baseline: a row each, nothing when there are none. */
export function FlagsCard({ d }: { d: HomeData }) {
	if (d.flags.length === 0) return null;
	return (
		<Card className="gap-0 rounded-3xl p-2">
			{d.flags.map((f) => {
				const w = flagWords(f.kind);
				return (
					<div
						key={f.kind}
						className="flex flex-col items-start gap-1 px-3 py-3"
					>
						<FlagPill
							icon={f.kind === "illness" ? HeartPulse : Dumbbell}
							tone="amber"
						>
							{w.label}
						</FlagPill>
						<p className="text-sm text-muted-foreground">
							{`${f.signals.join(", ")}. ${w.advice}`.replace(/^./, (c) =>
								c.toUpperCase(),
							)}
						</p>
					</div>
				);
			})}
		</Card>
	);
}
