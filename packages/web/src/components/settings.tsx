import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

/** Tighter on a phone: the page already has a gutter. */
export const CARD = "max-sm:[--card-spacing:--spacing(4)]";

/** A settings section's page: its card(s) under a link back to the list. */
export function SettingsPage({ children }: { children: ReactNode }) {
	return (
		<div className="space-y-4 sm:space-y-6">
			<Link
				to="/settings"
				className="-ml-1 flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
			>
				<ChevronLeft className="size-4" />
				Settings
			</Link>
			{children}
		</div>
	);
}
