import { createFileRoute } from "@tanstack/react-router";
import { About } from "@/components/about";
import { SettingsPage } from "@/components/settings";
import { t } from "@/i18n";

export const Route = createFileRoute("/_dash/settings/about")({
	component: RouteComponent,
});

function RouteComponent() {
	return (
		<SettingsPage title={t("account.settings.about")}>
			<About />
		</SettingsPage>
	);
}
