/**
 * How an integration's sync is going, in words: shared by the Integrations
 * list, a source's page and the notice above the app. A failure is always
 * said with words and an icon, never by colour alone.
 */
import { format, isThisYear, isToday } from "date-fns";
import { CircleAlert, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { UseIntegrationsReturn } from "@/api/integrations.query";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

type Integration = UseIntegrationsReturn[number];

/** The sync, when it is failing; otherwise nothing to say. */
export function failingSync({ sync }: Integration) {
	return sync?.status === "failing" && sync.error
		? { ...sync, error: sync.error }
		: null;
}

type Kind = NonNullable<ReturnType<typeof failingSync>>["error"]["kind"];

/** Reconnecting is on the member; a temporary failure is tried again. */
export const SYNC_TONE = {
	reconnect: { icon: CircleAlert, className: "text-destructive" },
	temporary: {
		icon: TriangleAlert,
		className: "text-amber-800 dark:text-amber-300",
	},
} as const satisfies Record<Kind, unknown>;

export const syncTitle = (name: string, kind: Kind) =>
	kind === "reconnect"
		? `${name} needs reconnecting`
		: `${name} sync is failing`;

/** The time too when it was today: a date alone hides an hourly sync. */
export function formatWhen(date: Date | string) {
	const d = new Date(date);
	return isToday(d) ? `today, ${format(d, "HH:mm")}` : format(d, "d MMM yyyy");
}

/** "20 Dec": short, for a sentence; the year only when it isn't this one. */
export function formatSince(date: Date | string) {
	const d = new Date(date);
	if (isToday(d)) return `${format(d, "HH:mm")} today`;
	return format(d, isThisYear(d) ? "d MMM" : "d MMM yyyy");
}

/** The second line of a source's row in the list. */
export function SyncSummary({ integration }: { integration: Integration }) {
	const failing = failingSync(integration);
	const { lastSyncedAt, lastDataAt } = integration;
	if (!failing)
		return (
			<p className="truncate text-xs text-muted-foreground">
				{lastSyncedAt
					? `Last synced ${formatWhen(lastSyncedAt)}`
					: // Just connected: its history import can be ahead of the first sync.
						lastDataAt
						? `Last new data ${formatWhen(lastDataAt)}`
						: "Not synced yet"}
			</p>
		);
	const { icon: Icon, className } = SYNC_TONE[failing.error.kind];
	return (
		<p className={`flex items-start gap-1.5 text-xs ${className}`}>
			<Icon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
			<span>
				{failing.error.kind === "reconnect"
					? "Needs reconnecting"
					: "Sync failing"}
				{lastSyncedAt && ` · last synced ${formatWhen(lastSyncedAt)}`}
			</span>
		</p>
	);
}

/** A failing source, explained on its page. `action`: what fixes it. */
export function SyncFailureAlert({
	name,
	integration,
	action,
}: {
	name: string;
	integration: Integration;
	action?: ReactNode;
}) {
	const failing = failingSync(integration);
	if (!failing) return null;
	const { error, failingSince, lastAttemptAt } = failing;
	const { icon: Icon, className } = SYNC_TONE[error.kind];
	const when = [
		failingSince && `Failing since ${formatWhen(failingSince)}`,
		lastAttemptAt && `last tried ${formatWhen(lastAttemptAt)}`,
	]
		.filter(Boolean)
		.join(" · ");
	return (
		<Alert className={className}>
			<Icon aria-hidden />
			<AlertTitle>{syncTitle(name, error.kind)}</AlertTitle>
			<AlertDescription>
				<p>{error.message}</p>
				{when && <p className="text-xs">{when}</p>}
			</AlertDescription>
			{action && <div className="col-start-2 mt-2">{action}</div>}
		</Alert>
	);
}
