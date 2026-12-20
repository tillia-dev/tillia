// What went into the biological-age estimate, behind a tap.

import { format, parseISO } from "date-fns";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { formatValue } from "@/lib/labs";
import { type InputRow, STALE_DAYS } from "@/lib/phenoage";

export function AgeInputsDialog({
	open,
	onOpenChange,
	inputs,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	inputs: InputRow[];
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Biological age (estimate)</DialogTitle>
					<DialogDescription>
						PhenoAge (Levine et al., 2018) from nine blood markers and your age
						on the day of the test. A research formula, not a diagnosis: one
						test moves it, so watch the trend across tests.
					</DialogDescription>
				</DialogHeader>
				<ul className="divide-y text-sm">
					{inputs.map((i) => (
						<li
							key={i.key}
							className="flex items-baseline justify-between gap-3 py-2"
						>
							<span className="flex flex-col">
								<span className="font-medium">{i.label}</span>
								<span className="text-xs text-muted-foreground tabular-nums">
									{i.date
										? format(parseISO(i.date), "d MMM yyyy")
										: "No result"}
								</span>
							</span>
							<span className="text-right tabular-nums">
								{i.value === null ? "—" : formatValue(i.value, i.unit)}{" "}
								<span className="text-xs text-muted-foreground">{i.unit}</span>
								{i.status !== "used" && (
									<span className="block text-xs text-muted-foreground">
										{i.status === "stale"
											? `older than ${Math.round(STALE_DAYS / 30.4)} months`
											: "missing"}
									</span>
								)}
							</span>
						</li>
					))}
				</ul>
			</DialogContent>
		</Dialog>
	);
}
