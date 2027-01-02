import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { sessionOptions } from "@/api/session.query";
import { MembersCard } from "@/components/members";
import { SettingsPage } from "@/components/settings";
import { t } from "@/i18n";

export const Route = createFileRoute("/_dash/settings/members")({
	component: RouteComponent,
});

/** The owner's page; anyone else goes back to the list, which hides it. */
function RouteComponent() {
	const { data: session } = useQuery(sessionOptions);
	if (session?.status !== "signed-in") return null;
	if (!session.user.owner) return <Navigate to="/settings" replace />;
	return (
		<SettingsPage title={t("account.settings.members")}>
			<MembersCard />
		</SettingsPage>
	);
}
