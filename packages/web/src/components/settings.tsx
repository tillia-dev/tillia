import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/app-shell";

// A section's page is the frame, so a card inside it would be one frame too
// many: cards that sections share (Integrations, Members) lose their box,
// and their title reads as a group label.
const FLAT =
	"[&_[data-slot=card]]:rounded-none [&_[data-slot=card]]:bg-transparent [&_[data-slot=card]]:py-0 [&_[data-slot=card]]:ring-0 [&_[data-slot=card]>*]:px-0 [&_[data-slot=card-title]]:text-sm [&_[data-slot=card-title]]:font-normal [&_[data-slot=card-title]]:text-muted-foreground";

/**
 * A settings page under its own title, which is the way back up: "‹ Garmin"
 * returns to Integrations, as a phone's settings do.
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
			<PageHeader
				title={
					<Link
						to={up}
						className="-ml-2 inline-flex items-center gap-1 hover:opacity-70"
					>
						<ChevronLeft aria-hidden className="size-7" />
						{title}
					</Link>
				}
			/>
			{children}
		</div>
	);
}

/** Rows in one rounded box, with an optional label above and note below. */
export function Group({
	label,
	note,
	children,
}: {
	label?: string;
	note?: ReactNode;
	children: ReactNode;
}) {
	return (
		<section className="space-y-2">
			{label && <h2 className="px-1 text-sm text-muted-foreground">{label}</h2>}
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
