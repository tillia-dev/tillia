import {
	createRootRouteWithContext,
	Navigate,
	Outlet,
} from "@tanstack/react-router";

import "../styles.css";
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
	{
		component: RootComponent,
		// Old links and bookmarks lead home, as in metallica.
		notFoundComponent: () => <Navigate to="/" replace />,
	},
);

function RootComponent() {
	const { queryClient } = Route.useRouteContext();
	return (
		<QueryClientProvider client={queryClient}>
			<TooltipProvider>
				<Outlet />
			</TooltipProvider>
		</QueryClientProvider>
	);
}
