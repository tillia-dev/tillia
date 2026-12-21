import { createFileRoute, Outlet } from "@tanstack/react-router";
import { SettingsMenu } from "@/components/settings";

export const Route = createFileRoute("/_dash/settings")({
	component: RouteComponent,
});

// Two panes from md up: the settings list on the left, the open section on
// the right. A phone gets only the section; its list is /settings itself.
function RouteComponent() {
	return (
		<div className="md:flex md:items-start md:gap-10">
			<aside className="hidden md:block">
				<SettingsMenu />
			</aside>
			<div className="min-w-0 flex-1">
				<Outlet />
			</div>
		</div>
	);
}
