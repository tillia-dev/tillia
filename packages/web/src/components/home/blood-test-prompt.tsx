// Home's rail: a dashed prompt when blood markers are overdue or were never
// tested, opening what to ask the lab for. Nothing when all are current.
import { Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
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
import { bloodTests, type TestItem, type TestStatus } from "@/lib/blood-tests";
import type { HomeData } from "./use-home";

export function BloodTestPrompt({ d }: { d: HomeData }) {
	const [open, setOpen] = useState(false);
	const tests = bloodTests(d.markers, d.birthDate, d.today);
	// Until the results arrive, nothing is known to be missing.
	if (d.markersPending || tests.due.length === 0) return null;
	const names = tests.due.slice(0, 3).map((i) => i.label);
	const more = tests.due.length - names.length;
	return (
		<>
			<button
				type="button"
				onClick={() => setOpen(true)}
				className="flex w-full items-center gap-3 rounded-3xl border-2 border-dashed border-red-500/50 bg-red-500/[0.03] px-4 py-3.5 text-left transition-colors hover:bg-red-500/[0.06] dark:border-red-400/50"
			>
				<span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-red-500/10 text-red-700 dark:text-red-400">
					<FlaskConical className="size-4" />
				</span>
				<span className="flex min-w-0 flex-1 flex-col">
					<span className="text-sm font-medium">
						{tests.ageOk ? "Time for a blood test" : "Get your biological age"}
					</span>
					<span className="truncate text-xs text-muted-foreground">
						Needs {names.join(", ")}
						{more > 0 ? ` +${more}` : ""}
					</span>
				</span>
				<ChevronRight className="size-4 shrink-0 text-muted-foreground" />
			</button>
			<WhatToTest open={open} onOpenChange={setOpen} tests={tests} />
		</>
	);
}

const TONE: Record<TestStatus, { dot: string; text: string }> = {
	current: {
		dot: "bg-emerald-500",
		text: "text-emerald-700 dark:text-emerald-400",
	},
	soon: { dot: "bg-amber-500", text: "text-amber-700 dark:text-amber-400" },
	due: { dot: "bg-red-500", text: "text-red-700 dark:text-red-400" },
};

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
						{i.date ? format(parseISO(i.date), "MMM yyyy") : "Missing"}
						{i.outOfRange ? " · out of range" : ""}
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
					<DialogTitle>What to test</DialogTitle>
					<DialogDescription>
						{toAsk.length} {toAsk.length === 1 ? "marker" : "markers"} to ask
						for. Green is current, amber due within two months, red overdue or
						never tested. Most markers are rechecked yearly, the blood count,
						kidney and liver every two years, ferritin every nine months, and
						anything out of range after three.
						{fasting
							? " Ask for a fasting sample: glucose and lipids need it."
							: ""}
					</DialogDescription>
				</DialogHeader>
				{/* Only the lists scroll: the title and the buttons stay. */}
				<div className="-mx-1 flex min-h-0 flex-col gap-4 overflow-y-auto px-1">
					<section className="flex flex-col gap-1">
						<h4 className="text-sm font-medium">For your biological age</h4>
						<Markers items={tests.ageItems} />
					</section>
					<section className="flex flex-col gap-1">
						<h4 className="text-sm font-medium">Yearly check-up</h4>
						<Markers items={tests.panelItems} />
					</section>
				</div>
				<div className="flex shrink-0 gap-2">
					<Button
						disabled={toAsk.length === 0}
						onClick={() => {
							navigator.clipboard.writeText(
								`Blood test${fasting ? " (fasting)" : ""}: ${toAsk.map((i) => i.label).join(", ")}`,
							);
							setCopied(true);
						}}
					>
						{copied ? <Check /> : <Copy />}
						{copied ? "Copied" : "Copy list"}
					</Button>
					<Button variant="outline" render={<Link to="/records" />}>
						Add results
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
