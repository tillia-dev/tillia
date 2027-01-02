import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
	ChevronLeft,
	ChevronRight,
	ExternalLink,
	FlaskConical,
	Info,
	KeyRound,
	LogOut,
	Plug,
	UserRound,
	Users,
	X,
} from "lucide-react";
import { createContext, type ReactNode, useContext, useRef } from "react";
import { instanceOptions } from "@/api/instance.query";
import { meOptions } from "@/api/me.query";
import { sessionOptions } from "@/api/session.query";
import { initials } from "@/components/app-shell";
import { bubble } from "@/components/back-button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogTitle,
} from "@/components/ui/dialog";
import { t } from "@/i18n";
import { signOut } from "@/lib/auth";
import { cn } from "@/lib/utils";

// A section's page is the frame, so a card inside it would be one frame too
// many: cards that sections share (Integrations, Members) lose their box,
// and their title reads as a group label. Not clipped either, so a focus
// ring at the edge shows whole.
const FLAT =
	"[&_[data-slot=card]]:overflow-visible [&_[data-slot=card]]:rounded-none [&_[data-slot=card]]:bg-transparent [&_[data-slot=card]]:py-0 [&_[data-slot=card]]:ring-0 [&_[data-slot=card]>*]:px-0 [&_[data-slot=card-title]]:text-sm [&_[data-slot=card-title]]:font-normal [&_[data-slot=card-title]]:text-muted-foreground";

/**
 * True inside the desktop Settings dialog: its pages drop the phone's back
 * bubble and boxed groups for flat rows, label left and value right.
 */
const InDialog = createContext(false);

// The data-slots below are for the new design, which lays these pages out its
// own way on a phone (new-design/settings.css).

/**
 * A settings page under its title, beside a back bubble one level up:
 * Garmin's returns to Integrations, as a phone's settings do. In the
 * dialog the list is beside the page, so only Garmin's kind keeps one.
 */
export function SettingsPage({
	title,
	up = "/settings",
	children,
}: {
	title: string;
	up?: "/settings" | "/settings/integrations";
	children: ReactNode;
}) {
	const inDialog = useContext(InDialog);
	const [upName, backToUp] =
		up === "/settings"
			? [t("account.settings.title"), t("account.settings.backToSettings")]
			: [
					t("account.settings.integrations"),
					t("account.settings.backToIntegrations"),
				];
	if (inDialog)
		return (
			<div className={`space-y-8 ${FLAT}`}>
				<div className="flex items-center gap-2">
					{up !== "/settings" && (
						<Link
							to={up}
							aria-label={t("common.back")}
							className={cn(bubble, "size-7")}
						>
							<ChevronLeft className="size-4" strokeWidth={2.5} />
						</Link>
					)}
					<h1 className="min-w-0 truncate title-section">{title}</h1>
				</div>
				{children}
			</div>
		);
	return (
		<div data-slot="settings-page" className={`max-w-xl space-y-8 ${FLAT}`}>
			{/* The metric pages' back bubble, but always one level up. */}
			<div data-slot="settings-head" className="flex items-center gap-3">
				<Link
					to={up}
					aria-label={backToUp}
					className={cn(bubble, "size-10 sm:size-8")}
				>
					<ChevronLeft className="size-5" strokeWidth={2.5} />
					<span className="hidden">{upName}</span>
				</Link>
				<h1 className="min-w-0 truncate title-page">{title}</h1>
			</div>
			{children}
		</div>
	);
}

/** Rows in one rounded box, with an optional label above and note below. */
export function Group({
	label,
	docs,
	note,
	children,
}: {
	label?: string;
	/** A docs page, linked at the right of the label. */
	docs?: string;
	note?: ReactNode;
	children: ReactNode;
}) {
	const inDialog = useContext(InDialog);
	return (
		<section data-slot="settings-group" className="space-y-2">
			{label && (
				<div
					data-slot="settings-label"
					className={cn(
						"flex items-baseline justify-between gap-3",
						!inDialog && "px-1",
					)}
				>
					<h2
						className={
							inDialog
								? "text-base font-medium"
								: "text-sm text-muted-foreground"
						}
					>
						{label}
					</h2>
					{docs && (
						<a
							href={docs}
							target="_blank"
							rel="noreferrer"
							className="inline-flex items-center gap-1 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
						>
							{t("account.settings.docs")}
							<ExternalLink aria-hidden className="size-3.5" />
						</a>
					)}
				</div>
			)}
			<div
				data-slot="settings-rows"
				className={
					inDialog
						? "divide-y [&>*]:px-0"
						: "divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10"
				}
			>
				{children}
			</div>
			{note && (
				<div
					data-slot="settings-note"
					className={cn("text-xs text-muted-foreground", !inDialog && "px-1")}
				>
					{note}
				</div>
			)}
		</section>
	);
}

/** One row of a group: a label, then its value or control. */
export function Row({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	const inDialog = useContext(InDialog);
	if (inDialog)
		return (
			<div className="flex min-h-14 items-center gap-6 py-2">
				<span className="shrink-0 text-sm">{label}</span>
				<div className="flex min-w-0 flex-1 items-center justify-end truncate text-sm text-muted-foreground [&_input]:text-right [&_input]:text-foreground">
					{children}
				</div>
			</div>
		);
	return (
		<div
			data-slot="settings-row"
			className="flex min-h-12 items-center gap-3 px-4 py-2"
		>
			<span className="w-28 shrink-0 text-sm text-muted-foreground">
				{label}
			</span>
			<div className="flex min-w-0 flex-1 items-center truncate text-sm">
				{children}
			</div>
		</div>
	);
}

// Profile stands alone at the top as who you are (initials, name, the email
// you sign in with); the rest
// are one group under it.
const SECTIONS = [
	{
		to: "/settings/access",
		get label() {
			return t("account.settings.access");
		},
		icon: KeyRound,
	},
	{
		to: "/settings/integrations",
		get label() {
			return t("account.settings.integrations");
		},
		icon: Plug,
	},
	{
		to: "/settings/members",
		get label() {
			return t("account.settings.members");
		},
		icon: Users,
		owner: true,
	},
	{
		to: "/settings/experimental",
		get label() {
			return t("account.settings.experimental");
		},
		icon: FlaskConical,
	},
	{
		to: "/settings/about",
		get label() {
			return t("account.settings.about");
		},
		icon: Info,
	},
] as const;

/** On the About row, when this server isn't the latest release. */
function UpdateDot() {
	const { data: instance } = useQuery(instanceOptions);
	if (!instance?.newVersion) return null;
	return (
		<span className="size-2 shrink-0 rounded-full bg-primary">
			<span className="sr-only">{t("account.about.updateAvailable")}</span>
		</span>
	);
}

const BOX = "block overflow-hidden rounded-xl border bg-card";
const ROW =
	"flex items-center gap-3 px-4 outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset active:bg-muted";

/** The settings list: a phone's /settings page. */
export function SettingsMenu() {
	const { data: me } = useQuery(meOptions);
	const { data: session } = useQuery(sessionOptions);
	const owner = session?.status === "signed-in" && session.user.owner;

	return (
		<div data-slot="settings-menu" className="max-w-xl space-y-4">
			<nav aria-label={t("account.settings.title")} className="space-y-4">
				<Link to="/settings/profile" className={cn(BOX, ROW, "py-3")}>
					<Avatar className="size-11">
						<AvatarFallback>
							{me ? initials(me.name, me.email) : ""}
						</AvatarFallback>
					</Avatar>
					<span className="min-w-0 flex-1">
						<span className="block truncate font-medium">
							{me?.name ?? t("account.settings.profile")}
						</span>
						<span className="block truncate text-sm text-muted-foreground">
							{me?.email ?? "\u00a0"}
						</span>
					</span>
					<ChevronRight className="size-4 text-muted-foreground" />
				</Link>
				<ul className={cn(BOX, "divide-y")}>
					{SECTIONS.filter((s) => !("owner" in s) || owner).map(
						({ to, label, icon: Icon }) => (
							<li key={to}>
								<Link to={to} className={cn(ROW, "py-3.5")}>
									<Icon className="size-5 text-muted-foreground" />
									<span className="flex-1">{label}</span>
									{to === "/settings/about" && <UpdateDot />}
									<ChevronRight className="size-4 text-muted-foreground" />
								</Link>
							</li>
						),
					)}
				</ul>
			</nav>

			<Button
				variant="outline"
				className="h-12 w-full justify-start rounded-xl bg-card px-4 text-destructive"
				onClick={() => void signOut()}
			>
				<LogOut className="size-4" />
				{t("account.signOut")}
			</Button>
			<p className="text-center text-xs text-muted-foreground">
				{t("account.settings.version", {
					version: import.meta.env.VITE_GIT_SHA || "dev",
				})}
			</p>
		</div>
	);
}

const SIDE_ROW =
	"flex h-9 shrink-0 items-center gap-3 rounded-lg px-3 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50";

const DIALOG_SECTIONS = [
	{
		to: "/settings/profile",
		get label() {
			return t("account.settings.profile");
		},
		icon: UserRound,
	},
	...SECTIONS,
] as const;

/**
 * Settings on a wider screen: a dialog over the app, opened from the
 * account menu, with the sections on the left and the open one on the
 * right. Each section keeps its own URL, so links into Settings and Back
 * work; closing returns to the page it was opened from.
 */
export function SettingsDialog({
	onClose,
	children,
}: {
	onClose: () => void;
	children: ReactNode;
}) {
	const { data: session } = useQuery(sessionOptions);
	const owner = session?.status === "signed-in" && session.user.owner;
	// Opening focuses the page, not the first section's link: no ring on
	// Profile, and the arrow keys scroll what's open.
	const page = useRef<HTMLDivElement>(null);
	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
		>
			<DialogContent
				initialFocus={page}
				// Its own ✕ sits in the header row, centred with the title.
				showCloseButton={false}
				className="flex h-[min(52rem,calc(100dvh-4rem))] w-[calc(100%-4rem)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-5xl"
			>
				<div className="flex h-14 shrink-0 items-center justify-between border-b pr-3 pl-6">
					<DialogTitle>{t("account.settings.title")}</DialogTitle>
					<DialogClose
						render={
							<Button
								variant="ghost"
								size="icon-sm"
								aria-label={t("common.close")}
							/>
						}
					>
						<X />
					</DialogClose>
				</div>
				<div className="flex min-h-0 flex-1">
					<nav
						aria-label={t("account.settings.title")}
						className="flex w-60 shrink-0 flex-col gap-1 overflow-y-auto border-r p-3"
					>
						{DIALOG_SECTIONS.filter((s) => !("owner" in s) || owner).map(
							({ to, label, icon: Icon }) => (
								<Link
									key={to}
									to={to}
									className={cn(SIDE_ROW, "data-[status=active]:bg-muted")}
								>
									<Icon className="size-4 text-muted-foreground" />
									<span className="flex-1">{label}</span>
									{to === "/settings/about" && <UpdateDot />}
								</Link>
							),
						)}
						<button
							type="button"
							className={cn(SIDE_ROW, "mt-auto cursor-pointer text-left")}
							onClick={() => void signOut()}
						>
							<LogOut className="size-4 text-muted-foreground" />
							{t("account.signOut")}
						</button>
					</nav>
					<div
						ref={page}
						tabIndex={-1}
						className="min-w-0 flex-1 overflow-y-auto px-8 py-6 outline-none"
					>
						<InDialog.Provider value>{children}</InDialog.Provider>
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
}

// Where the dialog was opened from, for closing back to it: the last page
// outside Settings (routes/_dash.tsx records it), or Home after a link
// straight into Settings.
let openedFrom = "/home";
export function rememberPage(href: string) {
	openedFrom = href;
}
export function pageBeforeSettings() {
	return openedFrom;
}
