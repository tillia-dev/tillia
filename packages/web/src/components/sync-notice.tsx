import { Link, useLocation } from "@tanstack/react-router";
import { useIntegrations } from "@/api/integrations.query";
import { vendorName } from "@/components/integrations";
import {
	failingSync,
	formatSince,
	SYNC_TONE,
	syncTitle,
} from "@/components/sync-state";
import { Alert } from "@/components/ui/alert";

/**
 * Says above any page that a source has stopped syncing, since old numbers
 * look like current ones. Not in Settings, which shows the state itself.
 */
export function SyncNotice() {
	const { pathname } = useLocation();
	const { integrations } = useIntegrations();
	if (pathname.startsWith("/settings")) return null;
	const failing = (integrations ?? []).flatMap((integration) => {
		const sync = failingSync(integration);
		return sync ? [{ vendor: integration.vendor, sync }] : [];
	});
	if (failing.length === 0) return null;

	return (
		<Alert role="status" className="gap-2">
			{failing.map(({ vendor, sync }) => {
				const { kind } = sync.error;
				const { icon: Icon, className } = SYNC_TONE[kind];
				return (
					<p key={vendor} className="flex items-start gap-2.5">
						<Icon
							aria-hidden
							className={`mt-0.5 size-4 shrink-0 ${className}`}
						/>
						<span>
							{syncTitle(vendorName(vendor), kind)}.{" "}
							{kind === "temporary"
								? "Tillia keeps trying. "
								: sync.failingSince &&
									`No new data since ${formatSince(sync.failingSince)}. `}
							<Link
								to="/settings/integrations/$vendor"
								params={{ vendor }}
								className="whitespace-nowrap underline underline-offset-3"
							>
								See details
							</Link>
						</span>
					</p>
				);
			})}
		</Alert>
	);
}
