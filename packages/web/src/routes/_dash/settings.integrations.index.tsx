import { createFileRoute } from "@tanstack/react-router";
import { Integrations } from "@/components/integrations";
import { SettingsPage } from "@/components/settings";
import { SyncAlerts } from "@/components/sync-alerts";

export const Route = createFileRoute("/_dash/settings/integrations/")({
	component: () => (
		<SettingsPage title="Integrations">
			<Integrations />
			<SyncAlerts />
		</SettingsPage>
	),
});
