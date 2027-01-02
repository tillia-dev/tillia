import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import {
	type CycleDay,
	cycleOptions,
	useDeleteCycleDay,
	useLogCycleDay,
} from "@/api/cycle.query";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-time-picker";
import {
	Drawer,
	DrawerContent,
	DrawerHeader,
	DrawerTitle,
	DrawerTrigger,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { t } from "@/i18n";
import { formatNumber } from "@/i18n/format";

const flows = ["none", "spotting", "light", "medium", "heavy"] as const;
const mucusKinds = ["dry", "sticky", "creamy", "watery", "eggwhite"] as const;
const lhResults = ["negative", "positive"] as const;

const today = () => format(new Date(), "yyyy-MM-dd");

/** The Cycle page's "+ Add": logs (or edits) a day in a drawer. */
export function AddCycleDay() {
	const [open, setOpen] = useState(false);
	return (
		<Drawer open={open} onOpenChange={setOpen}>
			<DrawerTrigger render={<Button />}>
				<Plus />
				{t("metrics.log.add")}
			</DrawerTrigger>
			{/* Taller than a drawer's default: the whole day fits a small phone. */}
			<DrawerContent className="data-[swipe-axis=y]:[--drawer-content-max-height:calc(100dvh-2.5rem)]">
				<DrawerHeader className="mx-auto w-full max-w-lg px-4 pt-6 pb-2 text-left group-data-[swipe-axis=y]/drawer-popup:text-left">
					<DrawerTitle>{t("metrics.log.title")}</DrawerTitle>
				</DrawerHeader>
				<div className="mx-auto w-full max-w-lg overflow-y-auto px-4 pt-2 pb-8">
					{/* Mounted only while open: every opening starts from today. */}
					{open && <LogDay onDone={() => setOpen(false)} />}
				</div>
			</DrawerContent>
		</Drawer>
	);
}

/** The day's fields, from today; also Home's Import sheet's Cycle. */
export function LogDay({ onDone }: { onDone: () => void }) {
	const { data } = useQuery(cycleOptions);
	const [date, setDate] = useState(today);
	const entry = data?.days.find((d) => d.date === date);
	return (
		// Remounts on another day (or once it's logged): the fields start from
		// that day's entry. The date sits in the form, beside the temperature.
		<DayForm
			key={`${date}:${!!entry}`}
			date={date}
			entry={entry}
			onDone={onDone}
			datePicker={
				<DatePicker
					aria-label={t("metrics.log.date")}
					// 44px and 16px text: a thumb's target, and no zoom on iOS.
					className="h-11 w-full text-base"
					value={date}
					max={today()}
					onChange={(v) => v && setDate(v)}
				/>
			}
		/>
	);
}

function Field({ label, children }: { label: string; children: ReactNode }) {
	return (
		// A label above its control, for every field: the controls all start
		// on the same edge, however wide their options run.
		<div className="flex flex-col items-start gap-1">
			<span className="text-sm text-muted-foreground">{label}</span>
			{children}
		</div>
	);
}

function Choice<T extends string>({
	options,
	label,
	value,
	onChange,
}: {
	options: readonly T[];
	label: (option: T) => string;
	value: T | null;
	onChange: (v: T | null) => void;
}) {
	return (
		// A segmented control, as the metric page's periods: one track, the
		// pick a raised pill. Tapping it again clears it.
		<ToggleGroup
			value={value ? [value] : []}
			onValueChange={([v]) => onChange((v as T | undefined) ?? null)}
			spacing={1}
			className="w-full rounded-full bg-muted p-1"
		>
			{options.map((o) => (
				<ToggleGroupItem
					key={o}
					value={o}
					className="h-9 min-w-0 flex-1 rounded-full px-1 text-[13px] text-muted-foreground hover:bg-transparent aria-pressed:bg-card dark:aria-pressed:bg-foreground/15 aria-pressed:text-foreground aria-pressed:shadow-sm"
				>
					{label(o)}
				</ToggleGroupItem>
			))}
		</ToggleGroup>
	);
}

function DayForm({
	date,
	entry,
	onDone,
	datePicker,
}: {
	date: string;
	entry?: CycleDay;
	onDone: () => void;
	datePicker: ReactNode;
}) {
	const log = useLogCycleDay();
	const remove = useDeleteCycleDay();
	const [temperature, setTemperature] = useState(
		entry?.temperatureC?.toString() ?? "",
	);
	const [flow, setFlow] = useState(entry?.flow ?? null);
	const [mucus, setMucus] = useState(entry?.mucus ?? null);
	const [lhTest, setLhTest] = useState(entry?.lhTest ?? null);
	const [notes, setNotes] = useState(entry?.notes ?? "");

	const temperatureC = temperature === "" ? null : Number(temperature);
	const invalid =
		temperatureC !== null &&
		(!/^\d+\.?\d{0,2}$/.test(temperature) ||
			temperatureC < 34 ||
			temperatureC > 42);
	// Kept with a point; shown with the language's own mark, either one typed.
	const mark = formatNumber(0.5, 1).slice(1, 2);

	return (
		// Tight enough to fit a small phone's sheet without scrolling.
		<form
			className="space-y-4"
			onSubmit={(e) => {
				e.preventDefault();
				if (invalid) return;
				log.mutate(
					{
						date,
						temperatureC,
						flow,
						mucus,
						lhTest,
						notes: notes.trim() || null,
					},
					{ onSuccess: onDone },
				);
			}}
		>
			{/* The date and the temperature on one row: the sheet's height is
			    the scarce thing. */}
			<div className="grid grid-cols-2 gap-3">
				<Field label={t("metrics.log.date")}>{datePicker}</Field>
				<Field label={t("metrics.log.temperature")}>
					<div className="flex w-full items-center">
						<Input
							inputMode="decimal"
							autoComplete="off"
							placeholder={formatNumber(36.5, 2)}
							className="h-11 min-w-0 flex-1 text-base"
							value={temperature.replace(".", mark)}
							aria-invalid={invalid}
							onChange={(e) =>
								setTemperature(e.target.value.trim().replace(",", "."))
							}
						/>
						<span className="ml-2 text-sm text-muted-foreground">{"°C"}</span>
					</div>
				</Field>
			</div>
			<Field label={t("metrics.log.flow")}>
				<Choice
					options={flows}
					label={(o) => t(`metrics.log.flows.${o}`)}
					value={flow}
					onChange={setFlow}
				/>
			</Field>
			<Field label={t("metrics.log.mucus")}>
				<Choice
					options={mucusKinds}
					label={(o) => t(`metrics.log.mucusKinds.${o}`)}
					value={mucus}
					onChange={setMucus}
				/>
			</Field>
			<Field label={t("metrics.log.lhTest")}>
				<Choice
					options={lhResults}
					label={(o) => t(`metrics.log.lhResults.${o}`)}
					value={lhTest}
					onChange={setLhTest}
				/>
			</Field>
			<Field label={t("metrics.log.notes")}>
				<Textarea
					aria-label={t("metrics.log.notes")}
					// One line until written in, then as tall as what's written.
					className="min-h-11 w-full text-base field-sizing-content"
					placeholder={t("metrics.log.notesHint")}
					value={notes}
					maxLength={1000}
					onChange={(e) => setNotes(e.target.value)}
				/>
			</Field>
			{/* The note over the buttons, Save the width of the sheet, Delete
			    a quieter line under it. */}
			{/* Pinned to the sheet's bottom: on the smallest phones the form
			    scrolls under it, and Save is always in reach. */}
			<div className="sticky bottom-0 -mx-4 flex flex-col gap-2 bg-gradient-to-t from-popover from-80% to-transparent px-4 pt-3 pb-1">
				{(log.isError || remove.isError || entry) && (
					<span className="text-center text-sm text-muted-foreground">
						{log.isError || remove.isError
							? t("metrics.log.failed")
							: t("metrics.log.replaces")}
					</span>
				)}
				<Button
					type="submit"
					disabled={invalid || log.isPending}
					className="h-12 w-full text-base"
				>
					{t("common.save")}
				</Button>
				{entry && (
					<Button
						type="button"
						variant="ghost"
						disabled={remove.isPending}
						className="h-11 w-full text-base text-destructive hover:text-destructive"
						onClick={() => remove.mutate(date, { onSuccess: onDone })}
					>
						{t("metrics.log.delete")}
					</Button>
				)}
			</div>
		</form>
	);
}
