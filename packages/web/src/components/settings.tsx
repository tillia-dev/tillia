import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
	ChevronLeft,
	ChevronRight,
	ExternalLink,
	KeyRound,
	LogOut,
	Plug,
	Users,
} from "lucide-react";
import type { ReactNode } from "react";
import { meOptions } from "@/api/me.query";
import { sessionOptions } from "@/api/session.query";
import { initials } from "@/components/app-shell";
import { bubble } from "@/components/back-button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth";
import { cn } from "@/lib/utils";

// A section's page is the frame, so a card inside it would be one frame too
// many: cards that sections share (Integrations, Members) lose their box,
// and their title reads as a group label. Not clipped either, so a focus
// ring at the edge shows whole.
const FLAT =
	"[&_[data-slot=card]]:overflow-visible [&_[data-slot=card]]:rounded-none [&_[data-slot=card]]:bg-transparent [&_[data-slot=card]]:py-0 [&_[data-slot=card]]:ring-0 [&_[data-slot=card]>*]:px-0 [&_[data-slot=card-title]]:text-sm [&_[data-slot=card-title]]:font-normal [&_[data-slot=card-title]]:text-muted-foreground";

/**
 * A settings page under its title, beside a back bubble one level up:
 * Garmin's returns to Integrations, as a phone's settings do. On a wider
 * screen the settings list stays beside the page, so a bubble back to it
 * would go nowhere new.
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
	return (
		<div className={`max-w-xl space-y-8 ${FLAT}`}>
			{/* The metric pages' back bubble, but always one level up. */}
			<div className="flex items-center gap-3">
				<Link
					to={up}
					aria-label="Back"
					className={cn(
						bubble,
						"size-10 sm:size-8",
						up === "/settings" && "md:hidden",
					)}
				>
					<ChevronLeft className="size-5" strokeWidth={2.5} />
				</Link>
				<h1 className="min-w-0 truncate font-display text-3xl font-semibold tracking-[-0.01em]">
					{title}
				</h1>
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
	return (
		<section className="space-y-2">
			{label && (
				<div className="flex items-baseline justify-between gap-3 px-1">
					<h2 className="text-sm text-muted-foreground">{label}</h2>
					{docs && (
						<a
							href={docs}
							target="_blank"
							rel="noreferrer"
							className="inline-flex items-center gap-1 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
						>
							Docs
							<ExternalLink aria-hidden className="size-3.5" />
						</a>
					)}
				</div>
			)}
			<div className="divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
				{children}
			</div>
			{note && <div className="px-1 text-xs text-muted-foreground">{note}</div>}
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
	return (
		<div className="flex min-h-12 items-center gap-3 px-4 py-2">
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
	{ to: "/settings/access", label: "Access", icon: KeyRound },
	{ to: "/settings/integrations", label: "Integrations", icon: Plug },
	{ to: "/settings/members", label: "Members", icon: Users, owner: true },
] as const;

const BOX = "block overflow-hidden rounded-xl border bg-card";
const ROW =
	"flex items-center gap-3 px-4 outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset active:bg-muted data-[status=active]:bg-muted";

/**
 * The settings list: the whole page on a phone, the left pane beside the
 * open page on a wider screen (where the row you're on is highlighted).
 */
export function SettingsMenu() {
	const { data: me } = useQuery(meOptions);
	const { data: session } = useQuery(sessionOptions);
	const owner = session?.status === "signed-in" && session.user.owner;

	return (
		<div className="max-w-xl space-y-4 md:w-64 md:shrink-0">
			<nav aria-label="Settings" className="space-y-4">
				<Link to="/settings/profile" className={cn(BOX, ROW, "py-3")}>
					<Avatar className="size-11">
						<AvatarFallback>
							{me ? initials(me.name, me.email) : ""}
						</AvatarFallback>
					</Avatar>
					<span className="min-w-0 flex-1">
						<span className="block truncate font-medium">
							{me?.name ?? "Profile"}
						</span>
						<span className="block truncate text-sm text-muted-foreground">
							{me?.email ?? "\u00a0"}
						</span>
					</span>
					<ChevronRight className="size-4 text-muted-foreground md:hidden" />
				</Link>
				<ul className={cn(BOX, "divide-y")}>
					{SECTIONS.filter((s) => !("owner" in s) || owner).map(
						({ to, label, icon: Icon }) => (
							<li key={to}>
								<Link to={to} className={cn(ROW, "py-3.5")}>
									<Icon className="size-5 text-muted-foreground" />
									<span className="flex-1">{label}</span>
									<ChevronRight className="size-4 text-muted-foreground md:hidden" />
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
				Sign out
			</Button>
			<p className="text-center text-xs text-muted-foreground">
				Tillia - Version {import.meta.env.VITE_GIT_SHA || "dev"}
			</p>
		</div>
	);
}
