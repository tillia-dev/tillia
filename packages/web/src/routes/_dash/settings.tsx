import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { pageBeforeSettings, SettingsDialog } from "@/components/settings";
import { useIsMobile } from "@/hooks/use-mobile";

export const Route = createFileRoute("/_dash/settings")({
	component: RouteComponent,
});

// A phone shows each section as a page (its list is /settings itself); a
// wider screen shows them in a dialog over the app.
function RouteComponent() {
	const navigate = useNavigate();
	const isMobile = useIsMobile();
	if (isMobile) return <Outlet />;
	return (
		<SettingsDialog
			onClose={() => void navigate({ href: pageBeforeSettings() })}
		>
			<Outlet />
		</SettingsDialog>
	);
}
