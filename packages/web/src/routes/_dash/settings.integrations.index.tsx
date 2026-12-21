import { createFileRoute } from "@tanstack/react-router";
import { Integrations } from "@/components/integrations";
import { SettingsPage } from "@/components/settings";

export const Route = createFileRoute("/_dash/settings/integrations/")({
	component: () => (
		<SettingsPage title="Integrations">
			<Integrations />
		</SettingsPage>
	),
});
