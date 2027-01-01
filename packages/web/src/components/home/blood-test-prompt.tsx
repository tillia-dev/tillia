// Home's rail: a dashed prompt when blood markers are overdue or were never
// tested, opening what to ask the lab for. Nothing when all are current.
import { Link } from "@tanstack/react-router";
import { parseISO } from "date-fns";
import { Check, ChevronRight, Copy, FlaskConical } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { t } from "@/i18n";
import { formatDate } from "@/i18n/format";
import { bloodTests, type TestItem, type TestStatus } from "@/lib/blood-tests";
import type { HomeData } from "./use-home";

export function BloodTestPrompt({ d }: { d: HomeData }) {
	const [open, setOpen] = useState(false);
	const tests = bloodTests(d.markers, d.birthDate, d.today);
	// Until the results arrive, nothing is known to be missing.
	if (d.markersPending || tests.due.length === 0) return null;
	const shown = tests.due.slice(0, 3);
	const names = shown.map((i) => i.label).join(", ");
	const more = tests.due.length - shown.length;
	return (
		<>
			<button
				type="button"
				onClick={() => setOpen(true)}
				className="flex w-full items-center gap-3 rounded-3xl border-2 border-dashed border-destructive/50 bg-destructive/[0.03] px-4 py-3.5 text-left transition-colors hover:bg-destructive/[0.06]"
			>
				<span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
					<FlaskConical className="size-4" />
				</span>
				<span className="flex min-w-0 flex-1 flex-col">
					<span className="text-sm font-medium">
						{tests.ageOk
							? t("home.bloodTest.time")
							: t("home.bloodTest.getAge")}
					</span>
					<span className="truncate text-xs text-muted-foreground">
						{more > 0
							? t("home.bloodTest.needsMore", { names, n: more })
							: t("home.bloodTest.needs", { names })}
					</span>
				</span>
				<ChevronRight className="size-4 shrink-0 text-muted-foreground" />
			</button>
			<WhatToTest open={open} onOpenChange={setOpen} tests={tests} />
		</>
	);
}

const TONE: Record<TestStatus, { dot: string; text: string }> = {
	current: { dot: "bg-good", text: "text-good" },
	soon: { dot: "bg-warn", text: "text-warn-ink" },
	due: { dot: "bg-destructive", text: "text-destructive" },
};

/** When it was last tested, and whether it was out of range then. */
function lastTest(i: TestItem) {
	const date = i.date
		? formatDate(parseISO(i.date), "monthYear")
		: t("home.bloodTest.missing");
	return i.outOfRange ? t("home.bloodTest.outOfRange", { date }) : date;
}

function Markers({ items }: { items: TestItem[] }) {
	return (
		<ul className="grid grid-cols-1 gap-x-8 text-sm sm:grid-cols-2">
			{items.map((i) => (
				<li key={i.key} className="flex items-center gap-2.5 border-b py-1.5">
					<span
						aria-hidden
						className={`size-2 shrink-0 rounded-full ${TONE[i.status].dot}`}
					/>
					<span className="flex-1 font-medium whitespace-nowrap">
						{i.label}
					</span>
					<span className={`text-xs whitespace-nowrap ${TONE[i.status].text}`}>
						{lastTest(i)}
					</span>
				</li>
			))}
		</ul>
	);
}

/** What to ask the lab for: the biological age's inputs, then the yearly panel. */
function WhatToTest({
	open,
	onOpenChange,
	tests,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	tests: ReturnType<typeof bloodTests>;
}) {
	const [copied, setCopied] = useState(false);
	const { toAsk, fasting } = tests;
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{t("home.bloodTest.title")}</DialogTitle>
					<DialogDescription>
						{t("home.bloodTest.about", {
							n: toAsk.length,
							fasting: fasting ? "yes" : "no",
						})}
					</DialogDescription>
				</DialogHeader>
				{/* Only the lists scroll: the title and the buttons stay. */}
				<div className="-mx-1 flex min-h-0 flex-col gap-4 overflow-y-auto px-1">
					<section className="flex flex-col gap-1">
						<h4 className="text-sm font-medium">
							{t("home.bloodTest.forAge")}
						</h4>
						<Markers items={tests.ageItems} />
					</section>
					<section className="flex flex-col gap-1">
						<h4 className="text-sm font-medium">
							{t("home.bloodTest.yearly")}
						</h4>
						<Markers items={tests.panelItems} />
					</section>
				</div>
				<div className="flex shrink-0 gap-2">
					<Button
						disabled={toAsk.length === 0}
						onClick={() => {
							const names = toAsk.map((i) => i.label).join(", ");
							navigator.clipboard.writeText(
								fasting
									? t("home.bloodTest.listFasting", { names })
									: t("home.bloodTest.list", { names }),
							);
							setCopied(true);
						}}
					>
						{copied ? <Check /> : <Copy />}
						{copied ? t("home.bloodTest.copied") : t("home.bloodTest.copy")}
					</Button>
					<Button variant="outline" render={<Link to="/records" />}>
						{t("home.bloodTest.add")}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
