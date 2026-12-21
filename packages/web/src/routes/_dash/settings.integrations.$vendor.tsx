import { createFileRoute } from "@tanstack/react-router";
import { IntegrationDetail, vendorName } from "@/components/integrations";
import { SettingsPage } from "@/components/settings";

export const Route = createFileRoute("/_dash/settings/integrations/$vendor")({
	component: RouteComponent,
});

function RouteComponent() {
	const { vendor } = Route.useParams();
	return (
		<SettingsPage title={vendorName(vendor)} up="/settings/integrations">
			<IntegrationDetail vendor={vendor} />
		</SettingsPage>
	);
}
