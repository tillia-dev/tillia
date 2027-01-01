import {
	createRootRouteWithContext,
	Navigate,
	Outlet,
} from "@tanstack/react-router";

import "../styles.css";
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OfflineBanner, useOnline } from "@/components/offline-banner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useLocale } from "@/i18n";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
	{
		component: RootComponent,
		// Old links and bookmarks lead home, as in metallica.
		notFoundComponent: () => <Navigate to="/" replace />,
	},
);

function RootComponent() {
	const { queryClient } = Route.useRouteContext();
	const online = useOnline();
	const locale = useLocale();
	return (
		<QueryClientProvider client={queryClient}>
			{/* Keyed: a new language draws everything again, whatever it kept. */}
			<TooltipProvider key={locale}>
				<OfflineBanner online={online} />
				<Outlet />
			</TooltipProvider>
		</QueryClientProvider>
	);
}
