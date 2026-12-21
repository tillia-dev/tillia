import { Link } from "@tanstack/react-router";
import { ChevronLeft, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { bubble } from "@/components/back-button";
import { cn } from "@/lib/utils";

// A section's page is the frame, so a card inside it would be one frame too
// many: cards that sections share (Integrations, Members) lose their box,
// and their title reads as a group label. Not clipped either, so a focus
// ring at the edge shows whole.
const FLAT =
	"[&_[data-slot=card]]:overflow-visible [&_[data-slot=card]]:rounded-none [&_[data-slot=card]]:bg-transparent [&_[data-slot=card]]:py-0 [&_[data-slot=card]]:ring-0 [&_[data-slot=card]>*]:px-0 [&_[data-slot=card-title]]:text-sm [&_[data-slot=card-title]]:font-normal [&_[data-slot=card-title]]:text-muted-foreground";

/**
 * A settings page under its title, beside a back bubble one level up:
 * Garmin's returns to Integrations, as a phone's settings do.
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
					className={cn(bubble, "size-10 sm:size-8")}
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
