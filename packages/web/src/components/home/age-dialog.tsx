// What went into the biological-age estimate, behind a tap.

import { parseISO } from "date-fns";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { t } from "@/i18n";
import { formatDate } from "@/i18n/format";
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
					<DialogTitle>{t("home.age.dialogTitle")}</DialogTitle>
					<DialogDescription>{t("home.age.about")}</DialogDescription>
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
										? formatDate(parseISO(i.date), "dayMonthYear")
										: t("home.age.noResult")}
								</span>
							</span>
							<span className="text-right tabular-nums">
								{i.value === null ? "—" : formatValue(i.value, i.unit)}{" "}
								<span className="text-xs text-muted-foreground">{i.unit}</span>
								{i.status !== "used" && (
									<span className="block text-xs text-muted-foreground">
										{i.status === "stale"
											? t("home.age.olderThan", {
													n: Math.round(STALE_DAYS / 30.4),
												})
											: t("home.age.missing")}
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
