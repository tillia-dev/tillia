import { createFileRoute, Navigate } from "@tanstack/react-router";
import { SettingsMenu } from "@/components/settings";
import { useIsMobile } from "@/hooks/use-mobile";

export const Route = createFileRoute("/_dash/settings/")({
	component: RouteComponent,
});

// A phone shows the list as its own page; a wider screen already has it in
// the left pane (routes/_dash/settings.tsx), so it opens the first section.
function RouteComponent() {
	return useIsMobile() ? (
		<SettingsMenu />
	) : (
		<Navigate to="/settings/profile" replace />
	);
}
