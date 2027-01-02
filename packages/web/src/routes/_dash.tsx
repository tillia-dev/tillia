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
	Home,
	LayoutGrid,
	PersonRunning,
	Settings,
} from "lucide-react";
import { useEffect, useMemo } from "react";
import { meOptions } from "@/api/me.query";
import { sessionOptions } from "@/api/session.query";
import {
	AppShell,
	PageHeader,
	type ShellLink,
	type ShellNavItem,
} from "@/components/app-shell";
import { BrandMark } from "@/components/brand-mark";
import { AddCycleDay } from "@/components/cycle-log-drawer";
import { ImportDrawer } from "@/components/import-drawer";
import { rememberPage } from "@/components/settings";
import { SignIn } from "@/components/sign-in";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { UpdateDialog } from "@/components/update-dialog";
import { useIsMobile } from "@/hooks/use-mobile";
import { t } from "@/i18n";
import { signOut } from "@/lib/auth";
import { greeting } from "@/lib/greeting";
import { onboardingRedirect } from "@/lib/onboarding";
import { NewDesign } from "@/new-design";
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

const home: ShellNavItem = {
	href: "/home",
	get label() {
		return t("account.nav.home");
	},
	icon: Home,
};
const data: ShellNavItem = {
	href: "/data",
	get label() {
		return t("account.nav.data");
	},
	icon: LayoutGrid,
};
const exercise: ShellNavItem = {
	href: "/exercise",
	get label() {
		return t("account.nav.exercise");
	},
	icon: PersonRunning,
};
const cycle: ShellNavItem = {
	href: "/cycle",
	get label() {
		return t("account.nav.cycle");
	},
	icon: Droplet,
};
const records: ShellNavItem = {
	href: "/records",
	get label() {
		return t("account.nav.records");
	},
	icon: FileText,
};
const settings: ShellNavItem = {
	href: "/settings",
	get label() {
		return t("account.nav.settings");
	},
	icon: Settings,
};

// The shell takes plain hrefs; TanStack's Link wants typed `to`s.
const ShellRouterLink: ShellLink = ({ href, ...props }) => (
	<Link to={href as keyof FileRoutesByTo} {...props} />
);

function RouteComponent() {
	const { pathname, href } = useLocation();
	const isMobile = useIsMobile();
	// The page under the desktop Settings dialog, to close back to.
	useEffect(() => {
		if (!pathname.startsWith("/settings")) rememberPage(href);
	}, [pathname, href]);
	const { data: session, isError: unavailable } = useQuery(sessionOptions);
	// Cycle is a tab for women only; until sex is known, the tabs go without it.
	const { data: me } = useQuery({
		...meOptions,
		enabled: session?.status === "signed-in",
	});
	// Settings is a tab on a phone; on a wider screen it's in the account
	// menu and opens as a dialog, as in most desktop apps.
	const nav = [
		home,
		data,
		exercise,
		...(me?.sex === "female" ? [cycle] : []),
		records,
		...(isMobile ? [settings] : []),
	];

	if (session && session.status !== "signed-in") return <SignIn />;
	// beforeLoad ran while signed out when sign-in happened on this page, so
	// the check repeats once the profile arrives.
	const onboarding = onboardingRedirect(me);
	if (onboarding) return <Navigate to={onboarding} replace />;

	// Turned on in Settings, Experimental: its own shell and pages. beforeLoad
	// has the profile by now, so the other design never shows first.
	if (me?.featureFlags.includes("new-design"))
		return (
			<>
				<NewDesign path={pathname} unavailable={unavailable} />
				<UpdateDialog path={pathname} />
			</>
		);

	// The shell and the page render at once, before the session is known: the
	// avatar waits in a same-size skeleton and each page shows its own.
	return (
		<AppShell
			app="Tillia"
			icon={BrandMark}
			nav={nav}
			path={pathname}
			Link={ShellRouterLink}
			user={session?.user}
			onSignOut={() => signOut()}
			menu={
				<DropdownMenuItem render={<Link to="/settings/profile" />}>
					<Settings /> {t("account.nav.settings")}
				</DropdownMenuItem>
			}
			version={import.meta.env.VITE_GIT_SHA || "dev"}
		>
			{/* Each page gets its own header. */}
			<RouteHeader key={pathname} actions={!unavailable} />
			{/* Not signed out: tillia didn't answer (5xx, network). */}
			{unavailable ? (
				<Alert variant="destructive">
					<AlertTitle>{t("account.unreachable")}</AlertTitle>
					<AlertDescription>{t("common.tryAgainSoon")}</AlertDescription>
				</Alert>
			) : (
				<Outlet />
			)}
			<UpdateDialog path={pathname} />
		</AppShell>
	);
}

/** `actions`: Add cycle day and Import, which need tillia to answer. */
function RouteHeader({ actions }: { actions: boolean }) {
	const { data: me } = useQuery(meOptions);
	const location = useLocation();
	const pageName = useMemo(() => {
		const path = location.pathname;
		if (path === "/" || path === "/home")
			return greeting(me?.name, new Date().getHours());
		if (path === "/cycle") return t("account.nav.cycle");
		if (path === "/data") return t("account.allData");
		// The phone's settings list. The pages that title themselves (below)
		// never show this one.
		return t("account.nav.settings");
	}, [location.pathname, me?.name]);

	// A single activity, metric, area or record has its own title and periods;
	// Documents draws its own header (search, filters and Add document), and
	// Exercise its own section headers; a settings page titles itself as its way back.
	if (
		location.pathname === "/records" ||
		location.pathname === "/exercise" ||
		/^\/(exercise|metric|area|records|settings)\/./.test(location.pathname)
	)
		return null;

	if (!actions) return <PageHeader title={pageName} />;

	return (
		<PageHeader title={pageName}>
			{/* Cycle days are logged here, not synced from anywhere. */}
			{location.pathname === "/cycle" ? (
				<AddCycleDay />
			) : (
				/* What's added by hand: cycle days, so for women only, as the
				   Cycle tab is. */
				location.pathname === "/home" &&
				me?.sex === "female" && <ImportDrawer />
			)}
		</PageHeader>
	);
}
