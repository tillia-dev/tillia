import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
	Check,
	ChevronDown,
	ChevronLeft,
	ChevronRight,
	Copy,
	KeyRound,
	LogOut,
	Plug,
	RefreshCw,
	User,
	Users,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { meOptions, useUpdateMe } from "@/api/me.query";
import { sessionOptions } from "@/api/session.query";
import { Integrations } from "@/components/integrations";
import { MembersCard } from "@/components/members";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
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
import { signOut } from "@/lib/auth";
import { docsUrl } from "@/lib/docs";
import { client } from "@/lib/hono";
import { cn } from "@/lib/utils";

/** Tighter on a phone: the page already has a gutter. */
const CARD = "max-sm:[--card-spacing:--spacing(4)]";

const SECTIONS = {
	profile: { label: "Profile", icon: User },
	access: { label: "Access", icon: KeyRound },
	integrations: { label: "Integrations", icon: Plug },
	members: { label: "Members", icon: Users },
} as const;
type Section = keyof typeof SECTIONS;

const isSection = (value: unknown): value is Section =>
	typeof value === "string" && Object.hasOwn(SECTIONS, value);

// On a phone the page is a settings list, and ?section= opens one card on
// its own. A desktop shows every card and ignores it.
export const Route = createFileRoute("/_dash/profile")({
	validateSearch: (search: Record<string, unknown>): { section?: Section } => ({
		section: isSection(search.section) ? search.section : undefined,
	}),
	component: RouteComponent,
});

/** Copies `text`, and says so on the button for two seconds. */
function useCopied() {
	const [copied, setCopied] = useState(false);
	return {
		copied,
		copy: async (text: string) => {
			await navigator.clipboard.writeText(text);
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		},
	};
}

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

function CopyButton({
	label,
	copied,
	onClick,
}: {
	label: string;
	copied: boolean;
	onClick: () => void;
}) {
	return (
		<Button
			variant="outline"
			onClick={onClick}
			className="shrink-0"
			aria-label={label}
		>
			{copied ? <Check className="size-4" /> : <Copy className="size-4" />}
			{copied ? "Copied" : "Copy"}
		</Button>
	);
}

/**
 * The personal key, for scripts and API clients (POST /api/cron/:vendor).
 * The server keeps only its hash, so a key is seen once: when it is made.
 * Making one (confirmed) replaces the one before, which stops working.
 */
function ApiKey() {
	const [key, setKey] = useState<string>();
	const [open, setOpen] = useState(false);
	const { copied, copy } = useCopied();
	const create = useMutation({
		mutationFn: async () => {
			const res = await client.api.me["api-key"].$post();
			if (!res.ok) throw new Error(`/api/me/api-key: ${res.status}`);
			return (await res.json()).apiKey;
		},
		onSuccess: (apiKey) => {
			setKey(apiKey);
			setOpen(false);
		},
	});

	return (
		<div className="space-y-2">
			<div className="flex items-center gap-2">
				<code className="flex-1 truncate rounded-lg bg-muted px-3 py-2 font-mono text-sm">
					Bearer {key ?? "tillia_sk_••••••••••••••••"}
				</code>
				{key ? (
					<CopyButton
						label="Copy key"
						copied={copied}
						onClick={() => copy(`Bearer ${key}`)}
					/>
				) : (
					<Button
						variant="outline"
						className="shrink-0"
						onClick={() => setOpen(true)}
					>
						<RefreshCw className="size-4" />
						New key
					</Button>
				)}
			</div>
			{/* One line, before and after: nothing below moves. */}
			<p className="h-4 truncate text-xs text-muted-foreground">
				{key
					? "Shown only now: copy it before you leave this page."
					: "Only you see a new key, once."}
			</p>
			<AlertDialog
				open={open}
				onOpenChange={(next) => {
					setOpen(next);
					if (!next) create.reset();
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Make a new key?</AlertDialogTitle>
						<AlertDialogDescription>
							Your current key stops working: whatever uses it needs the new
							one. The new key is shown once.
						</AlertDialogDescription>
					</AlertDialogHeader>
					{create.isError && (
						<p className="text-sm text-muted-foreground">
							Couldn't make one: {create.error.message}
						</p>
					)}
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={create.isPending}
							onClick={() => create.mutate()}
						>
							Make a new key
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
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
	const { data: session } = useQuery(sessionOptions);
	const { section } = Route.useSearch();
	const owner = session?.status === "signed-in" && session.user.owner;
	const sections = (Object.keys(SECTIONS) as Section[]).filter(
		(key) => key !== "members" || owner,
	);
	// On a phone: only the open section's card, or none under the list.
	const shown = (key: Section) =>
		section === key ? undefined : "max-sm:hidden";

	return (
		<div className="space-y-4 sm:space-y-6">
			{section ? (
				<Link
					to="/profile"
					className="-ml-1 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground sm:hidden"
				>
					<ChevronLeft className="size-4" />
					Back
				</Link>
			) : (
				<nav aria-label="Settings" className="sm:hidden">
					<ul className="divide-y overflow-hidden rounded-xl border bg-card">
						{sections.map((key) => {
							const { label, icon: Icon } = SECTIONS[key];
							return (
								<li key={key}>
									<Link
										to="/profile"
										search={{ section: key }}
										className="flex items-center gap-3 px-4 py-3.5 active:bg-muted"
									>
										<Icon className="size-5 text-muted-foreground" />
										<span className="flex-1">{label}</span>
										<ChevronRight className="size-4 text-muted-foreground" />
									</Link>
								</li>
							);
						})}
					</ul>
				</nav>
			)}

			<Card className={cn(CARD, shown("profile"))}>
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

			<Card className={cn(CARD, shown("access"))}>
				<CardHeader>
					<CardTitle>API key</CardTitle>
					<CardDescription>
						For scripts that sync an integration or import a WHOOP export. It
						signs in nowhere else.{" "}
						<a
							href={`${docsUrl("sync")}#from-a-script`}
							target="_blank"
							rel="noreferrer"
							className="underline underline-offset-4 hover:text-foreground"
						>
							How to use it
						</a>
					</CardDescription>
				</CardHeader>
				<CardContent>
					<ApiKey />
				</CardContent>
			</Card>

			<div
				id="integrations"
				className={cn("scroll-mt-6", shown("integrations"))}
			>
				<Integrations />
			</div>

			{owner && (
				<div className={shown("members")}>
					<MembersCard />
				</div>
			)}

			{/* The account's last word: under the list on a phone. */}
			<div
				className={cn(
					"flex flex-col items-center gap-3 pt-2",
					section && "max-sm:hidden",
				)}
			>
				<Button
					variant="outline"
					className="w-full max-sm:h-12 max-sm:justify-start max-sm:rounded-xl max-sm:bg-card max-sm:px-4 max-sm:text-destructive sm:w-auto"
					onClick={() => void signOut()}
				>
					<LogOut className="size-4" />
					Sign out
				</Button>
				<p className="text-xs text-muted-foreground">
					Tillia - Version {import.meta.env.VITE_GIT_SHA || "dev"}
				</p>
			</div>
		</div>
	);
}
