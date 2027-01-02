import {
	createFormHook,
	createFormHookContexts,
	useSelector,
} from "@tanstack/react-form";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-time-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/i18n";
import { formatNumber } from "@/i18n/format";
import { cn } from "@/lib/utils";

/**
 * Every form in the app is a TanStack Form (AGENTS.md). This is the kit:
 * `useAppForm` is `useForm` with these field components attached, so a form
 * renders `<form.AppField name="profile.name">{(f) => <f.TextField … />}`,
 * typed from its `defaultValues` down to each nested path.
 *
 * The form stays headless: values, validation and state live in TanStack
 * Form; these components only draw a labelled control, its hint and its
 * error, and each subscribes to its own field, so typing in one doesn't
 * re-render the others. Validators return a message string or undefined.
 */
export const { fieldContext, formContext, useFieldContext, useFormContext } =
	createFormHookContexts();

/** The first error, once the member has left the field or tried to go on. */
function useFieldError() {
	const field = useFieldContext<unknown>();
	const meta = useSelector(field.store, (s) => s.meta);
	const error = meta.errors.find(Boolean);
	return meta.isBlurred && error ? String(error) : undefined;
}

function Frame({
	label,
	hint,
	children,
	error,
	pending,
}: {
	label: ReactNode;
	hint?: ReactNode;
	children: ReactNode;
	error?: string;
	pending?: boolean;
}) {
	const field = useFieldContext<unknown>();
	const id = field.name;
	return (
		<div className="flex flex-col gap-2">
			<Label htmlFor={id}>{label}</Label>
			{children}
			<p
				id={`${id}-message`}
				aria-live="polite"
				className={cn(
					"min-h-5 text-sm",
					error ? "text-destructive" : "text-muted-foreground",
				)}
			>
				{error ?? (pending ? t("account.ui.checking") : hint)}
			</p>
		</div>
	);
}

/** Props every control gets: the field's id, and its error wired for screen readers. */
function useControlProps() {
	const field = useFieldContext<unknown>();
	const error = useFieldError();
	return {
		id: field.name,
		name: field.name,
		"aria-invalid": error ? true : undefined,
		"aria-describedby": `${field.name}-message`,
		onBlur: field.handleBlur,
	};
}

function TextField({
	label,
	hint,
	multiline,
	...props
}: {
	label: ReactNode;
	hint?: ReactNode;
	multiline?: boolean;
} & Omit<React.ComponentProps<"input">, "value" | "onChange" | "onBlur">) {
	const field = useFieldContext<string>();
	const value = useSelector(field.store, (s) => s.value);
	const pending = useSelector(field.store, (s) => s.meta.isValidating);
	const control = useControlProps();
	return (
		<Frame label={label} hint={hint} error={useFieldError()} pending={pending}>
			{multiline ? (
				<Textarea
					{...control}
					placeholder={props.placeholder}
					value={value}
					onChange={(e) => field.handleChange(e.target.value)}
				/>
			) : (
				<Input
					{...props}
					{...control}
					value={value}
					onChange={(e) => field.handleChange(e.target.value)}
				/>
			)}
		</Frame>
	);
}

/**
 * A text field inside a settings row: the row shows the label, so it's for
 * screen readers here, and the input has no box of its own. Its error shows
 * under it once the member has left it.
 */
function RowTextField({
	label,
	...props
}: { label: string } & Omit<
	React.ComponentProps<"input">,
	"value" | "onChange" | "onBlur"
>) {
	const field = useFieldContext<string>();
	const value = useSelector(field.store, (s) => s.value);
	const error = useFieldError();
	const control = useControlProps();
	return (
		<div className="flex min-w-0 flex-1 flex-col">
			<Label htmlFor={control.id} className="sr-only">
				{label}
			</Label>
			<input
				{...props}
				{...control}
				value={value}
				onChange={(e) => field.handleChange(e.target.value)}
				className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
			/>
			<p
				id={`${control.id}-message`}
				aria-live="polite"
				className={error ? "text-xs text-destructive" : "sr-only"}
			>
				{error}
			</p>
		</div>
	);
}

/**
 * A decimal number kept as the text typed: only digits and one decimal point
 * get in (a comma counts as one), up to `decimals` places, so letters never
 * reach the value. The value's point shows as the language writes it. Parse
 * it where it's saved.
 */
function NumberField({
	label,
	hint,
	unit,
	decimals = 1,
}: {
	label: ReactNode;
	hint?: ReactNode;
	unit: string;
	decimals?: number;
}) {
	const field = useFieldContext<string>();
	const value = useSelector(field.store, (s) => s.value);
	const control = useControlProps();
	const mark = formatNumber(0.5, 1).slice(1, 2);
	const clean = (raw: string) => {
		const [whole = "", ...rest] = raw
			.replace(",", ".")
			.replace(/[^\d.]/g, "")
			.split(".");
		return rest.length ? `${whole}.${rest.join("").slice(0, decimals)}` : whole;
	};
	return (
		<Frame label={label} hint={hint} error={useFieldError()}>
			<div className="relative">
				<Input
					{...control}
					inputMode="decimal"
					autoComplete="off"
					value={value.replace(".", mark)}
					onChange={(e) => field.handleChange(clean(e.target.value))}
					className="pr-14"
				/>
				<span
					aria-hidden="true"
					className="pointer-events-none absolute inset-y-0 right-5 flex items-center text-sm text-muted-foreground"
				>
					{unit}
				</span>
			</div>
		</Frame>
	);
}

/** A "YYYY-MM-DD" day, picked on the shadcn Calendar. */
function DateField({
	label,
	hint,
	min,
	max,
	yearPicker,
}: {
	label: ReactNode;
	hint?: ReactNode;
	min?: string;
	max?: string;
	yearPicker?: boolean;
}) {
	const field = useFieldContext<string>();
	const value = useSelector(field.store, (s) => s.value);
	return (
		<Frame label={label} hint={hint} error={useFieldError()}>
			<DatePicker
				id={field.name}
				value={value || undefined}
				onChange={(v) => {
					field.handleChange(v ?? "");
					field.handleBlur();
				}}
				min={min}
				max={max}
				yearPicker={yearPicker}
			/>
		</Frame>
	);
}

/** A card with a native radio or checkbox inside, so keys and screen readers just work. */
export function ChoiceCard({
	type,
	name,
	checked,
	onChange,
	title,
	badge,
	description,
}: {
	type: "radio" | "checkbox";
	name: string;
	checked: boolean;
	onChange: () => void;
	title: ReactNode;
	badge?: ReactNode;
	description?: ReactNode;
}) {
	return (
		<label
			className={cn(
				"flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50",
				checked
					? "border-foreground bg-primary/5 ring-1 ring-foreground"
					: "border-border hover:bg-muted/50",
			)}
		>
			<input
				type={type}
				name={name}
				checked={checked}
				onChange={onChange}
				className="sr-only"
			/>
			<span
				aria-hidden="true"
				className={cn(
					"mt-0.5 flex size-5 shrink-0 items-center justify-center border",
					type === "radio" ? "rounded-full" : "rounded-md",
					checked
						? "border-foreground bg-foreground text-background"
						: "border-input",
				)}
			>
				{checked ? <Check className="size-3" /> : null}
			</span>
			<span className="flex-1">
				<span className="font-semibold">{title}</span>
				{badge}
				{description ? (
					<span className="block text-sm text-muted-foreground">
						{description}
					</span>
				) : null}
			</span>
		</label>
	);
}

/** One of a few string options, as a radio group of cards. */
function ChoiceField<T extends string>({
	label,
	hint,
	options,
}: {
	label: ReactNode;
	hint?: ReactNode;
	options: { value: T; title: ReactNode; description?: ReactNode }[];
}) {
	const field = useFieldContext<T | "">();
	const value = useSelector(field.store, (s) => s.value);
	const error = useFieldError();
	return (
		<fieldset
			className="flex flex-col gap-3"
			aria-describedby={`${field.name}-message`}
		>
			<legend className="sr-only">{label}</legend>
			{options.map((o) => (
				<ChoiceCard
					key={o.value}
					type="radio"
					name={field.name}
					checked={value === o.value}
					onChange={() => {
						field.handleChange(o.value);
						field.handleBlur();
					}}
					title={o.title}
					description={o.description}
				/>
			))}
			<p
				id={`${field.name}-message`}
				aria-live="polite"
				className={cn(
					"min-h-5 text-sm",
					error ? "text-destructive" : "text-muted-foreground",
				)}
			>
				{error ?? hint}
			</p>
		</fieldset>
	);
}

/** Submit, disabled while the form can't be submitted or is submitting. */
function SubmitButton({
	children,
	pendingLabel,
	className,
}: {
	children: ReactNode;
	pendingLabel?: ReactNode;
	className?: string;
}) {
	const form = useFormContext();
	const canSubmit = useSelector(form.store, (s) => s.canSubmit);
	const isSubmitting = useSelector(form.store, (s) => s.isSubmitting);
	return (
		<Button
			type="submit"
			disabled={!canSubmit || isSubmitting}
			className={className}
		>
			{isSubmitting && pendingLabel ? pendingLabel : children}
		</Button>
	);
}

export const { useAppForm, withForm } = createFormHook({
	fieldContext,
	formContext,
	fieldComponents: {
		TextField,
		RowTextField,
		NumberField,
		DateField,
		ChoiceField,
	},
	formComponents: { SubmitButton },
});
