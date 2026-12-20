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
				Add
			</DrawerTrigger>
			{/* Taller than a drawer's default: the whole day fits a small phone. */}
			<DrawerContent className="data-[swipe-axis=y]:[--drawer-content-max-height:calc(100dvh-2.5rem)]">
				<DrawerHeader className="mx-auto w-full max-w-lg px-4 pt-6 pb-2 text-left group-data-[swipe-axis=y]/drawer-popup:text-left">
					<DrawerTitle className="text-xl font-semibold">Log a day</DrawerTitle>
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
					aria-label="Date"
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
	value,
	onChange,
}: {
	options: readonly T[];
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
					className="h-9 min-w-0 flex-1 rounded-full px-1 text-[13px] text-muted-foreground hover:bg-transparent aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm"
				>
					{o === "eggwhite"
						? "Egg white"
						: o.charAt(0).toUpperCase() + o.slice(1)}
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
		(Number.isNaN(temperatureC) || temperatureC < 34 || temperatureC > 42);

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
				<Field label="Date">{datePicker}</Field>
				<Field label="Temperature">
					<div className="flex w-full items-center">
						<Input
							type="number"
							step={0.01}
							min={34}
							max={42}
							inputMode="decimal"
							placeholder="36.50"
							className="h-11 min-w-0 flex-1 text-base"
							value={temperature}
							aria-invalid={invalid}
							onChange={(e) => setTemperature(e.target.value)}
						/>
						<span className="ml-2 text-sm text-muted-foreground">°C</span>
					</div>
				</Field>
			</div>
			<Field label="Flow">
				<Choice options={flows} value={flow} onChange={setFlow} />
			</Field>
			<Field label="Mucus">
				<Choice options={mucusKinds} value={mucus} onChange={setMucus} />
			</Field>
			<Field label="LH test">
				<Choice options={lhResults} value={lhTest} onChange={setLhTest} />
			</Field>
			<Field label="Notes">
				<Textarea
					aria-label="Notes"
					// One line until written in, then as tall as what's written.
					className="min-h-11 w-full text-base field-sizing-content"
					placeholder="Anything that might throw the numbers: ill, alcohol, travel, a late night"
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
							? "Couldn't save; try again."
							: "Already logged; saving replaces it."}
					</span>
				)}
				<Button
					type="submit"
					disabled={invalid || log.isPending}
					className="h-12 w-full text-base"
				>
					Save
				</Button>
				{entry && (
					<Button
						type="button"
						variant="ghost"
						disabled={remove.isPending}
						className="h-11 w-full text-base text-destructive hover:text-destructive"
						onClick={() => remove.mutate(date, { onSuccess: onDone })}
					>
						Delete this day
					</Button>
				)}
			</div>
		</form>
	);
}
