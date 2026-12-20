import { useQuery } from "@tanstack/react-query";
import {
	createFileRoute,
	Link,
	Navigate,
	Outlet,
	redirect,
	useLocation,
} from "@tanstack/react-router";
import {
	Droplet,
	FileText,
	Footprints,
	Home,
	LayoutGrid,
	RefreshCw,
	User,
} from "lucide-react";
import { useMemo, useState } from "react";
import { meOptions } from "@/api/me.query";
import { sessionOptions } from "@/api/session.query";
import {
	AppShell,
	PageHeader,
	type ShellLink,
	type ShellNavItem,
} from "@/components/app-shell";
import { BrandMarkMono } from "@/components/brand-mark";
import { AddCycleDay } from "@/components/cycle-log-drawer";
import { ImportDrawer } from "@/components/import-drawer";
import { SignIn } from "@/components/sign-in";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth";
import { greeting } from "@/lib/greeting";
import { onboardingRedirect } from "@/lib/onboarding";
import type { FileRoutesByTo } from "@/routeTree.gen";

export const Route = createFileRoute("/_dash")({
	// A member who hasn't been through first-run setup goes there first.
	// Signed out, /api/me fails and the page shows sign-in as before.
	beforeLoad: async ({ context }) => {
		const me = await context.queryClient
			.fetchQuery(meOptions)
			.catch(() => undefined);
		const to = onboardingRedirect(me);
		if (to) throw redirect({ to, replace: true });
	},
	component: RouteComponent,
});

const home: ShellNavItem = { href: "/home", label: "Home", icon: Home };
const data: ShellNavItem = {
	href: "/data",
	label: "All data",
	icon: LayoutGrid,
};
const exercise: ShellNavItem = {
	href: "/exercise",
	label: "Exercise",
	icon: Footprints,
};
const cycle: ShellNavItem = { href: "/cycle", label: "Cycle", icon: Droplet };
const records: ShellNavItem = {
	href: "/records",
	label: "Documents",
	icon: FileText,
};
const profile: ShellNavItem = {
	href: "/profile",
	label: "Profile",
	icon: User,
};

// The shell takes plain hrefs; TanStack's Link wants typed `to`s.
const ShellRouterLink: ShellLink = ({ href, ...props }) => (
	<Link to={href as keyof FileRoutesByTo} {...props} />
);

function RouteComponent() {
	const { pathname } = useLocation();
	const { data: session, isError: unavailable } = useQuery(sessionOptions);
	// Cycle is a tab for women only; until sex is known, the tabs go without it.
	const { data: me } = useQuery({
		...meOptions,
		enabled: session?.status === "signed-in",
	});
	const nav =
		me?.sex === "female"
			? [home, data, exercise, cycle, records, profile]
			: [home, data, exercise, records, profile];

	if (session && session.status !== "signed-in") return <SignIn />;
	// beforeLoad ran while signed out when sign-in happened on this page, so
	// the check repeats once the profile arrives.
	const onboarding = onboardingRedirect(me);
	if (onboarding) return <Navigate to={onboarding} replace />;

	// The shell and the page render at once, before the session is known: the
	// avatar waits in a same-size skeleton and each page shows its own.
	return (
		<AppShell
			app="Tillia"
			icon={BrandMarkMono}
			nav={nav}
			path={pathname}
			Link={ShellRouterLink}
			user={session?.user}
			onSignOut={() => signOut()}
			version={import.meta.env.VITE_GIT_SHA || "dev"}
		>
			{/* Each page gets its own header. */}
			<RouteHeader key={pathname} actions={!unavailable} />
			{/* Not signed out: tillia didn't answer (5xx, network). */}
			{unavailable ? (
				<Alert variant="destructive">
					<AlertTitle>Can't reach tillia's sign-in</AlertTitle>
					<AlertDescription>Try again in a moment.</AlertDescription>
				</Alert>
			) : (
				<Outlet />
			)}
		</AppShell>
	);
}

/** `actions`: Sync, which needs tillia to answer. */
function RouteHeader({ actions }: { actions: boolean }) {
	const { data: me } = useQuery(meOptions);
	const location = useLocation();
	const [syncing, setSyncing] = useState(false);

	const handleSync = async () => {
		setSyncing(true);
		try {
			const res = await fetch("/api/cron/sync", { method: "POST" });
			const data = await res.json();
			if (res.ok) {
				alert(
					`Sync complete!\nWithings: ${data.results?.[0]?.imported || 0} records\nGarmin: ${data.results?.[1]?.imported || 0} records`,
				);
				window.location.reload();
			} else {
				alert(data.error || "Sync failed");
			}
		} catch {
			alert("Sync failed");
		} finally {
			setSyncing(false);
		}
	};

	const pageName = useMemo(() => {
		const path = location.pathname;
		if (path === "/" || path === "/home")
			return greeting(me?.name, new Date().getHours());
		if (path === "/cycle") return "Cycle";
		if (path === "/profile") return "Profile";
		if (path === "/data") return "All data";
		// Detail routes end in an opaque id, so the section name comes from
		// the first segment rather than the last.
		if (path.startsWith("/exercise")) return "Exercise";
		if (path.startsWith("/records")) return "Documents";
		const lastSegment = path.split("/").pop();
		return lastSegment
			? lastSegment.charAt(0).toUpperCase() + lastSegment.slice(1)
			: "Home";
	}, [location.pathname, me?.name]);

	// A single activity, metric, area or record has its own title and periods;
	// Documents draws its own header (search, filters and Add document).
	if (
		location.pathname === "/records" ||
		/^\/(exercise|metric|area|records)\/./.test(location.pathname)
	)
		return null;

	if (!actions) return <PageHeader title={pageName} />;

	return (
		<PageHeader title={pageName}>
			{/* Cycle days are logged here, not synced from anywhere. */}
			{location.pathname === "/cycle" ? (
				<AddCycleDay />
			) : (
				<>
					{/* What's added by hand: cycle days, so for women only, as the
					    Cycle tab is. */}
					{location.pathname === "/home" && me?.sex === "female" && (
						<ImportDrawer />
					)}
					<Button variant="outline" onClick={handleSync} disabled={syncing}>
						<RefreshCw className={syncing ? "animate-spin" : undefined} />
						{syncing ? "Syncing..." : "Sync"}
					</Button>
				</>
			)}
		</PageHeader>
	);
}
