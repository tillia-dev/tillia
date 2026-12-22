import { Link } from "@tanstack/react-router";
import { ChevronRight, TriangleAlert } from "lucide-react";
import { useIntegrations } from "@/api/integrations.query";
import { vendorName } from "@/components/integrations";
import { failingSync, formatSince, syncTitle } from "@/components/sync-state";
import { cn } from "@/lib/utils";

/**
 * Home's amber card for a source that has been failing for a while (the
 * server says when, `syncAlert`), since old numbers look like current ones.
 * A brief failure shows only in Settings. Drawn like the blood test prompt
 * it sits above.
 */
export function SyncNotice({ className }: { className?: string }) {
	const { integrations } = useIntegrations();
	const failing = (integrations ?? []).flatMap((integration) => {
		const sync = integration.syncAlert && failingSync(integration);
		return sync ? [{ vendor: integration.vendor, sync }] : [];
	});
	if (failing.length === 0) return null;

	return (
		<div role="status" className={cn("flex flex-col gap-3", className)}>
			{failing.map(({ vendor, sync: { error, failingSince } }) => {
				const since = failingSince && formatSince(failingSince);
				return (
					<Link
						key={vendor}
						to="/settings/integrations/$vendor"
						params={{ vendor }}
						className="flex items-center gap-3 rounded-3xl border-2 border-dashed border-amber-500/60 bg-amber-500/[0.06] px-4 py-3.5 transition-colors hover:bg-amber-500/10 dark:border-amber-400/50"
					>
						<span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300">
							<TriangleAlert aria-hidden className="size-4" />
						</span>
						<span className="flex min-w-0 flex-1 flex-col">
							<span className="text-sm font-medium">
								{syncTitle(vendorName(vendor), error.kind)}
							</span>
							<span className="text-xs text-muted-foreground">
								{error.kind === "reconnect"
									? `No new data since ${since}`
									: `Since ${since}. Tillia keeps trying.`}
							</span>
						</span>
						<ChevronRight
							aria-hidden
							className="size-4 shrink-0 text-muted-foreground"
						/>
					</Link>
				);
			})}
		</div>
	);
}
