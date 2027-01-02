import { ChevronLeft, ChevronRight } from "lucide-react";
import { bubble } from "@/components/back-button";
import { cn } from "@/lib/utils";

/** ‹ label ›: a missing handler disables its arrow. `wide`: the arrows at
 *  the edges of the row, the size of the segmented control above them. */
export function Stepper({
	label,
	earlier,
	later,
	onEarlier,
	onLater,
	wide = false,
}: {
	wide?: boolean;
	label: string;
	earlier: string;
	later: string;
	onEarlier?: () => void;
	onLater?: () => void;
}) {
	return (
		<div
			className={cn(
				"flex shrink-0 items-center gap-2",
				wide && "w-full justify-between",
			)}
		>
			<button
				type="button"
				aria-label={earlier}
				disabled={!onEarlier}
				onClick={onEarlier}
				className={cn(bubble, wide ? "size-10" : "size-9 sm:size-7")}
			>
				<ChevronLeft className="size-4" strokeWidth={2.5} />
			</button>
			<span
				className={cn(
					"text-sm font-medium tabular-nums",
					// Two dates with their years are wider than a phone in Spanish.
					wide ? "text-center text-balance" : "whitespace-nowrap",
				)}
			>
				{label}
			</span>
			<button
				type="button"
				aria-label={later}
				disabled={!onLater}
				onClick={onLater}
				className={cn(bubble, wide ? "size-10" : "size-9 sm:size-7")}
			>
				<ChevronRight className="size-4" strokeWidth={2.5} />
			</button>
		</div>
	);
}
