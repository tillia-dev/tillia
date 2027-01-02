import { ChevronsUpDown, LogOut } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupContent,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarProvider,
	SidebarRail,
	SidebarTrigger,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";

/**
 * The app's frame.
 *
 * From tablet width: the shadcn Sidebar (inset, folds to icons with ⌘B or
 * the trigger in its footer) with the app, its sections and the account
 * menu. Phones: a bottom tab bar instead (thumb reach, like metallica), above
 * the home indicator; the account is the Settings tab. No top bar on either,
 * unless a page passes a `status`.
 *
 * Also exports PageHeader and SignInScreen, so pages and sign-in match too.
 *
 * It knows nothing about the app's router: pass a `Link` that takes an href.
 * The theme is neutral; the app sets its accent by overriding `--primary`.
 *
 * Render it straight away, before the session is known (`user` undefined): the
 * header, nav and main region don't depend on it, and the avatar is held by a
 * skeleton of the same size, so nothing moves when the user arrives.
 */

export type ShellNavItem = {
	href: string;
	label: string;
	icon: ComponentType<{ className?: string }>;
	/** Match only this exact path, not its children. */
	exact?: boolean;
};

export type ShellLink = ComponentType<{
	href: string;
	className?: string;
	"aria-current"?: "page";
	children: ReactNode;
}>;

export type ShellUser = { name: string; email: string };

export function isActive(item: ShellNavItem, path: string) {
	return item.exact
		? path === item.href
		: path === item.href || path.startsWith(`${item.href}/`);
}

export function initials(name: string | undefined, email: string) {
	const parts = (name || email).trim().split(/\s+/);
	return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function AppShell({
	app,
	icon: AppIcon,
	nav,
	path,
	Link,
	user,
	onSignOut,
	version,
	menu,
	headerClassName,
	status,
	children,
}: {
	app: string;
	icon: ComponentType<{ className?: string }>;
	nav: ShellNavItem[];
	/** The current pathname, for the active link. */
	path: string;
	Link: ShellLink;
	/** Undefined while the session is loading. */
	user: ShellUser | undefined;
	onSignOut: () => void;
	/** The commit the running bundle was built from; "dev" when built outside a deploy. */
	version: string;
	/** Extra account-menu items (DropdownMenuItem), shown above Sign out. */
	menu?: ReactNode;
	/** On the top bar, e.g. to change how much shows through it. */
	headerClassName?: string;
	/** At the right of the top bar, e.g. a background import's progress. */
	status?: ReactNode;
	children: ReactNode;
}) {
	const isMobile = useIsMobile();
	const accountMenu = user ? (
		<AccountMenuItems
			user={user}
			menu={menu}
			onSignOut={onSignOut}
			version={version}
		/>
	) : null;
	return (
		<SidebarProvider>
			{/* Phones have no sidebar (not even a closed sheet): their sections
			    are in the bottom tab bar, the account in Settings. */}
			{isMobile ? null : (
				<Sidebar variant="inset" collapsible="icon">
					{/* Tighter at the sides when open; folded, the icons keep the
					    padding that centres them in the strip. With no side padding
					    the scrolling list would clip a focus ring, so rings are
					    drawn inside. */}
					<SidebarHeader className="px-0 pt-0 group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:pt-2">
						<SidebarMenu>
							<SidebarMenuItem>
								<SidebarMenuButton
									size="lg"
									className="focus-visible:ring-inset"
									render={
										<Link href={nav[0]?.href ?? "/"}>
											<AppIcon className="size-7! shrink-0" />
											<span className="title text-xl">{app}</span>
										</Link>
									}
								/>
							</SidebarMenuItem>
						</SidebarMenu>
					</SidebarHeader>
					<SidebarContent>
						<SidebarGroup className="px-0 group-data-[collapsible=icon]:px-2">
							<SidebarGroupContent>
								<SidebarMenu aria-label={t("account.nav.main")}>
									{nav.map((item) => (
										<SidebarMenuItem key={item.href}>
											<SidebarMenuButton
												isActive={isActive(item, path)}
												className="focus-visible:ring-inset data-active:[&_svg]:text-primary [&_svg]:size-[18px]"
												tooltip={item.label}
												render={
													<Link
														href={item.href}
														aria-current={
															isActive(item, path) ? "page" : undefined
														}
													>
														<item.icon />
														<span>{item.label}</span>
													</Link>
												}
											/>
										</SidebarMenuItem>
									))}
								</SidebarMenu>
							</SidebarGroupContent>
						</SidebarGroup>
					</SidebarContent>
					<SidebarFooter className="px-0 pb-0 group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:pb-2">
						{/* There's no top bar: folding the sidebar is done here. */}
						<SidebarTrigger className="text-muted-foreground" />
						<SidebarMenu>
							<SidebarMenuItem>
								{user ? (
									<DropdownMenu>
										<DropdownMenuTrigger
											render={
												<SidebarMenuButton
													size="lg"
													className="focus-visible:ring-inset data-popup-open:bg-sidebar-accent"
												/>
											}
										>
											<Avatar className="size-8">
												<AvatarFallback>
													{initials(user.name, user.email)}
												</AvatarFallback>
											</Avatar>
											<span className="grid flex-1 text-left text-sm leading-tight">
												<span className="truncate font-medium">
													{user.name}
												</span>
												<span className="truncate text-xs text-muted-foreground">
													{user.email}
												</span>
											</span>
											<ChevronsUpDown className="ml-auto size-4" />
										</DropdownMenuTrigger>
										<DropdownMenuContent
											side="top"
											align="start"
											className="w-60"
										>
											{accountMenu}
										</DropdownMenuContent>
									</DropdownMenu>
								) : (
									<Skeleton
										aria-hidden
										className="h-14 w-full rounded-lg group-data-[collapsible=icon]:size-8"
									/>
								)}
							</SidebarMenuItem>
						</SidebarMenu>
					</SidebarFooter>
					{/* The edge still toggles; no line on hover. */}
					<SidebarRail className="hover:after:bg-transparent" />
				</Sidebar>
			)}
			{/* SidebarInset, as a div: it would be a <main> around the header
			    (no longer the page's banner) and the page's own <main>. Folded,
			    the icon column sits mid-way between the window edge and the
			    panel: no extra left margin on the panel. The panel is the card's
			    lighter paper against the sidebar's. On phones the page is the
			    background itself, the colour of the browser's bar (index.html). */}
			<div
				data-slot="sidebar-inset"
				className="relative flex w-full min-w-0 flex-1 flex-col md:bg-card md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-2xl md:peer-data-[variant=inset]:ring-1 md:peer-data-[variant=inset]:ring-border"
			>
				{/* No top bar: each page has its own title, the account and Sign
				    out are in Settings (and, wider, in the sidebar). Only a page's
				    status, when it has one, gets a bar. */}
				{status ? (
					<header
						className={cn(
							"sticky top-0 z-20 border-b bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur md:rounded-t-2xl md:bg-card/80",
							headerClassName,
						)}
					>
						<div className="mx-auto flex h-12 max-w-5xl items-center justify-end px-4 sm:px-5 md:max-w-none md:px-6">
							{status}
						</div>
					</header>
				) : (
					<div aria-hidden className="pt-[env(safe-area-inset-top)]" />
				)}

				{/* Bottom padding clears the tab bar on phones. */}
				<main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-5 sm:py-8 md:max-w-none md:px-6 md:pb-8">
					{children}
				</main>
			</div>

			<nav
				aria-label={t("account.nav.main")}
				className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
			>
				<ul className="flex">
					{nav.map((item) => (
						<li key={item.href} className="flex-1">
							<Link
								href={item.href}
								aria-current={isActive(item, path) ? "page" : undefined}
								className={cn(
									// The active tab gets a top rule and heavier label, not colour alone.
									"relative flex h-14 flex-col items-center justify-center gap-0.5 font-medium text-muted-foreground transition-colors before:absolute before:inset-x-5 before:top-0 before:h-0.5 before:rounded-full active:bg-accent",
									isActive(item, path) &&
										"font-semibold text-primary before:bg-primary",
								)}
							>
								<item.icon className="size-5" />
								<span className="max-w-full truncate px-0.5 text-[10px] tracking-tight">
									{item.label}
								</span>
							</Link>
						</li>
					))}
				</ul>
			</nav>
		</SidebarProvider>
	);
}

/** The account menu, in the sidebar's footer. */
function AccountMenuItems({
	user,
	menu,
	onSignOut,
	version,
}: {
	user: ShellUser;
	menu?: ReactNode;
	onSignOut: () => void;
	version: string;
}) {
	return (
		<>
			<DropdownMenuGroup>
				<DropdownMenuLabel>
					<div className="truncate text-sm font-medium text-foreground">
						{user.name}
					</div>
					<div className="truncate text-xs text-muted-foreground">
						{user.email}
					</div>
				</DropdownMenuLabel>
			</DropdownMenuGroup>
			<DropdownMenuSeparator />
			{menu}
			{menu ? <DropdownMenuSeparator /> : null}
			<DropdownMenuItem onClick={onSignOut}>
				<LogOut /> {t("account.signOut")}
			</DropdownMenuItem>
			<DropdownMenuSeparator />
			<DropdownMenuGroup>
				<DropdownMenuLabel>
					<div className="text-xs text-muted-foreground">
						{t("account.version")}
					</div>
					<div className="font-mono text-xs text-foreground">
						{version.slice(0, 7)}
					</div>
				</DropdownMenuLabel>
			</DropdownMenuGroup>
		</>
	);
}

/**
 * Page title row: title and description, with actions that wrap below on
 * phones. Top-aligned, so the title starts at main's first content pixel in
 * every app, however tall the actions are.
 */
export function PageHeader({
	title,
	description,
	children,
}: {
	title: ReactNode;
	description?: ReactNode;
	children?: ReactNode;
}) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
			<div className="min-w-0">
				<h1 className="title-page">{title}</h1>
				{description ? (
					<p className="text-sm text-muted-foreground">{description}</p>
				) : null}
			</div>
			{children ? (
				<div className="flex flex-wrap items-center gap-2">{children}</div>
			) : null}
		</div>
	);
}

/**
 * The sign-in screen, in the landing page's look: the form on paper at the
 * left, the meadow painting framed at the right where there's room beside it
 * (never on phones), its sky deepened behind the words as the landing's hero
 * is, and dimmed towards dusk in the dark. What it asks for is `children` (a
 * password form, or a button that hands off to the OIDC provider); invites and
 * the MCP consent page use the same frame.
 */
export function SignInScreen({
	app,
	icon: AppIcon,
	title,
	description,
	children,
}: {
	app: string;
	icon: ComponentType<{ className?: string }>;
	title: ReactNode;
	description?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="front-door grid min-h-svh bg-background text-foreground lg:grid-cols-[minmax(440px,1fr)_1.25fr]">
			<div className="relative order-last m-3 mt-[calc(0.75rem+env(safe-area-inset-top))] hidden overflow-hidden rounded-3xl bg-sky lg:block">
				<picture>
					<source
						type="image/avif"
						srcSet="/sign-in/meadow-960.avif 960w, /sign-in/meadow-1672.avif 1672w"
						sizes="56vw"
					/>
					<source
						type="image/webp"
						srcSet="/sign-in/meadow-960.webp 960w, /sign-in/meadow-1672.webp 1672w"
						sizes="56vw"
					/>
					{/* Lazy, so a phone that never shows it doesn't download it. */}
					<img
						loading="lazy"
						src="/sign-in/meadow-1280.jpg"
						alt=""
						className="absolute inset-0 size-full object-cover object-[center_75%] dark:brightness-[0.7]"
					/>
				</picture>
				<div className="absolute inset-0 bg-linear-to-b from-sky from-10% to-transparent to-50%" />
				<p className="title absolute inset-x-0 top-12 text-center text-[clamp(40px,4.4vw,68px)] leading-[1.02] text-cloud">
					{t.rich("account.front.tagline", { br: () => <br /> })}
				</p>
			</div>
			<div className="flex flex-col px-6 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-12 lg:pt-10">
				<span className="title flex items-center gap-2.5 text-2xl">
					<AppIcon className="size-7" />
					{app}
				</span>
				<main className="my-auto w-full max-w-[380px] py-10">
					<h1 className="title text-[42px] leading-[1.05]">{title}</h1>
					{description ? (
						<p className="mt-3 text-base text-muted-foreground">
							{description}
						</p>
					) : null}
					<div className="mt-8 flex flex-col gap-4">{children}</div>
				</main>
				<p className="text-[13px] text-balance text-muted-foreground">
					{t("account.front.about", { app })}
					<br />
					{t.rich("account.versionLine", {
						version: (import.meta.env.VITE_GIT_SHA || "dev").slice(0, 7),
						mono: (chunks) => <span className="font-mono">{chunks}</span>,
					})}
				</p>
			</div>
		</div>
	);
}
