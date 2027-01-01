import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { meOptions, useUpdateMe } from "@/api/me.query";
import { useAppForm } from "@/components/form";
import { Group, Row, SettingsPage } from "@/components/settings";
import { DatePicker } from "@/components/ui/date-time-picker";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { LANGUAGES, LOCALES, t, useLocale } from "@/i18n";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_dash/settings/profile")({
	component: RouteComponent,
});

const SEXES = [
	{ value: "male", label: "Male" },
	{ value: "female", label: "Female" },
] as const;

/** What body-fat ranges depend on. Saved as soon as it changes. */
function AboutYou({
	sex,
	birthDate,
}: {
	sex: "male" | "female" | null;
	birthDate: string | null;
}) {
	const update = useUpdateMe();
	// What was just chosen shows at once, not after the profile refetches.
	const pending = update.isPending ? update.variables : undefined;
	const shownSex = pending?.sex !== undefined ? pending.sex : sex;
	const shownBirth =
		pending?.birthDate !== undefined ? pending.birthDate : birthDate;
	return (
		<Group
			label="About you"
			note={
				update.isError
					? "Couldn't save; try again."
					: "Sets your body-composition ranges."
			}
		>
			<Row label="Sex">
				<DropdownMenu>
					<DropdownMenuTrigger
						aria-label="Sex"
						className={cn(
							"inline-flex h-8 w-full max-w-44 items-center justify-between gap-2 rounded-full border bg-card px-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
							!shownSex && "font-normal text-muted-foreground",
						)}
					>
						{SEXES.find((x) => x.value === shownSex)?.label ?? "Not set"}
						<ChevronDown aria-hidden className="size-4 text-muted-foreground" />
					</DropdownMenuTrigger>
					<DropdownMenuContent align="start" className="min-w-44">
						{SEXES.map((x) => (
							<DropdownMenuItem
								key={x.value}
								onClick={() => update.mutate({ sex: x.value })}
							>
								{x.label}
							</DropdownMenuItem>
						))}
					</DropdownMenuContent>
				</DropdownMenu>
			</Row>
			<Row label="Born">
				<DatePicker
					aria-label="Born"
					className="h-8 w-full max-w-44"
					value={shownBirth ?? undefined}
					max={new Date().toISOString().slice(0, 10)}
					yearPicker
					clearable
					placeholder="Not set"
					onChange={(value) => update.mutate({ birthDate: value ?? null })}
				/>
			</Row>
		</Group>
	);
}

/**
 * The member's name, edited in place: saved on Enter or on leaving the
 * field, when it changed and is 1 to 120 characters (what the server takes).
 */
function NameField({ name }: { name: string }) {
	const update = useUpdateMe();
	const form = useAppForm({
		defaultValues: { name },
		onSubmit: ({ value }) => {
			const next = value.name.trim();
			if (next !== name) update.mutate({ name: next });
		},
	});
	return (
		<form
			className="flex min-w-0 flex-1"
			onSubmit={(e) => {
				e.preventDefault();
				void form.handleSubmit();
			}}
		>
			<form.AppField
				name="name"
				validators={{
					onChange: ({ value }) =>
						!value.trim()
							? "Your name can't be empty"
							: value.trim().length > 120
								? "Up to 120 characters"
								: undefined,
				}}
				listeners={{ onBlur: () => void form.handleSubmit() }}
			>
				{(f) => (
					<f.RowTextField
						label="Name"
						autoComplete="name"
						enterKeyHint="done"
					/>
				)}
			</form.AppField>
		</form>
	);
}

/** What the app is in. Until it's chosen, the browser's language. */
function LanguageMenu() {
	const update = useUpdateMe();
	const active = useLocale();
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				aria-label={t("account.language")}
				className="inline-flex h-8 w-full max-w-44 items-center justify-between gap-2 rounded-full border bg-card px-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
			>
				{LANGUAGES[active].name}
				<ChevronDown aria-hidden className="size-4 text-muted-foreground" />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="min-w-44">
				{LOCALES.map((locale) => (
					<DropdownMenuItem
						key={locale}
						lang={LANGUAGES[locale].tag}
						onClick={() => update.mutate({ locale })}
					>
						{LANGUAGES[locale].name}
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function RouteComponent() {
	const { data: me } = useQuery(meOptions);

	return (
		<SettingsPage title="Profile">
			<Group label="Account">
				<Row label="Name">
					{me ? (
						<NameField name={me.name} />
					) : (
						<Skeleton className="h-4 w-40" />
					)}
				</Row>
				<Row label="Email">
					{me ? me.email : <Skeleton className="h-4 w-40" />}
				</Row>
				<Row label="Member since">
					{!me ? (
						<Skeleton className="h-4 w-40" />
					) : me.createdAt ? (
						new Date(me.createdAt).toLocaleDateString("en-GB", {
							day: "numeric",
							month: "short",
							year: "numeric",
						})
					) : (
						"N/A"
					)}
				</Row>
				<Row label={t("account.language")}>
					{me ? <LanguageMenu /> : <Skeleton className="h-8 w-44" />}
				</Row>
			</Group>

			{me ? (
				<AboutYou sex={me.sex} birthDate={me.birthDate} />
			) : (
				<Group label="About you">
					{["Sex", "Born"].map((label) => (
						<Row key={label} label={label}>
							<Skeleton className="h-8 w-44" />
						</Row>
					))}
				</Group>
			)}
		</SettingsPage>
	);
}
