import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { meOptions, useUpdateMe } from "@/api/me.query";
import { CARD, SettingsPage } from "@/components/settings";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardAction,
	CardContent,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-time-picker";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_dash/settings/profile")({
	component: RouteComponent,
});

/**
 * One labelled line of a card: the same label column and height whether it
 * shows text, a control or a skeleton.
 */
function Row({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="flex h-8 items-center gap-3">
			<span className="w-24 shrink-0 text-sm text-muted-foreground sm:w-28">
				{label}
			</span>
			<div className="flex min-w-0 flex-1 items-center truncate text-sm">
				{children}
			</div>
		</div>
	);
}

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
		<div className="space-y-3 border-t pt-4">
			<Row label="Sex">
				<DropdownMenu>
					<DropdownMenuTrigger
						aria-label="Sex"
						className={cn(
							"inline-flex h-8 w-full max-w-44 items-center justify-between gap-2 rounded-full border bg-background px-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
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
			{/* One line, loading or loaded: nothing below moves. */}
			<p className="h-4 truncate text-xs text-muted-foreground">
				{update.isError
					? "Couldn't save; try again."
					: "Sets your body-composition ranges."}
			</p>
		</div>
	);
}

function RouteComponent() {
	const { data: me } = useQuery(meOptions);

	return (
		<SettingsPage>
			<Card className={CARD}>
				<CardHeader>
					<CardTitle>Account</CardTitle>
					<CardAction>
						<Button
							variant="outline"
							size="sm"
							nativeButton={false}
							render={<Link to="/onboarding" />}
						>
							Run setup again
						</Button>
					</CardAction>
				</CardHeader>
				<CardContent className="space-y-3">
					{me ? (
						<>
							<Row label="Name">{me.name}</Row>
							<Row label="Email">{me.email}</Row>
							<Row label="Member since">
								{me.createdAt
									? new Date(me.createdAt).toLocaleDateString("en-GB", {
											day: "numeric",
											month: "short",
											year: "numeric",
										})
									: "N/A"}
							</Row>
							<AboutYou sex={me.sex} birthDate={me.birthDate} />
						</>
					) : (
						<>
							{["Name", "Email", "Member since"].map((label) => (
								<Row key={label} label={label}>
									<Skeleton className="h-4 w-40" />
								</Row>
							))}
							{/* The same block as AboutYou, so the cards below stay put. */}
							<div className="space-y-3 border-t pt-4">
								{["Sex", "Born"].map((label) => (
									<Row key={label} label={label}>
										<Skeleton className="h-8 w-44" />
									</Row>
								))}
								<Skeleton className="h-4 w-48" />
							</div>
						</>
					)}
				</CardContent>
			</Card>
		</SettingsPage>
	);
}
