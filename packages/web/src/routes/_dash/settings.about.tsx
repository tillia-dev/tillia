import { createFileRoute } from "@tanstack/react-router";
import { About } from "@/components/about";
import { SettingsPage } from "@/components/settings";

export const Route = createFileRoute("/_dash/settings/about")({
	component: RouteComponent,
});

function RouteComponent() {
	return (
		<SettingsPage title="About & feedback">
			<About />
		</SettingsPage>
	);
}
