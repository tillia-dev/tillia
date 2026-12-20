import { ChevronRight, ChevronsUpDown, LogOut } from "lucide-react";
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
import { cn } from "@/lib/utils";

/**
 * The app's frame.
 *
 * From tablet width: the shadcn Sidebar (inset, folds to icons with ⌘B or
 * the trigger) with the app, its sections and the account menu, and a thin
 * sticky top bar naming the section. Phones: a top bar with the account menu
 * and a bottom tab bar instead (thumb reach, like metallica), above the home
 * indicator.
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
	const here = nav.find((item) => isActive(item, path));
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
			{/* Phones have no sidebar (not even a closed sheet): their account
			    menu is in the top bar, their sections in the bottom tab bar. */}
			{isMobile ? null : (
				<Sidebar variant="inset" collapsible="icon">
					{/* Tighter at the sides when open; folded, the icons keep the
					    padding that centres them in the strip. */}
					<SidebarHeader className="px-0 pt-0 group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:pt-2">
						<SidebarMenu>
							<SidebarMenuItem>
								<SidebarMenuButton
									size="lg"
									render={
										<Link href={nav[0]?.href ?? "/"}>
											<span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
												<AppIcon className="size-4" />
											</span>
											<span className="font-semibold tracking-tight">
												{app}
											</span>
										</Link>
									}
								/>
							</SidebarMenuItem>
						</SidebarMenu>
					</SidebarHeader>
					<SidebarContent>
						<SidebarGroup className="px-0 group-data-[collapsible=icon]:px-2">
							<SidebarGroupContent>
								<SidebarMenu aria-label="Main">
									{nav.map((item) => (
										<SidebarMenuItem key={item.href}>
											<SidebarMenuButton
												isActive={isActive(item, path)}
												className="[&_svg]:size-[18px]"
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
						<SidebarMenu>
							<SidebarMenuItem>
								{user ? (
									<DropdownMenu>
										<DropdownMenuTrigger
											render={
												<SidebarMenuButton
													size="lg"
													className="data-popup-open:bg-sidebar-accent"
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
			    panel: no extra left margin on the panel. The panel is the card white
			    against the sidebar's grey. Phones keep the page
			    colour they had before the sidebar. */}
			<div
				data-slot="sidebar-inset"
				className="relative flex w-full min-w-0 flex-1 flex-col bg-muted/40 md:bg-card md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-xl md:peer-data-[variant=inset]:shadow-sm"
			>
				{isMobile ? (
					<header
						className={cn(
							"sticky top-0 z-20 border-b bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur",
							headerClassName,
						)}
					>
						{/* The account avatar at the left, the sections in the
						    bottom tab bar. */}
						<div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4 sm:px-5">
							{user ? (
								<DropdownMenu>
									<DropdownMenuTrigger className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
										<Avatar>
											<AvatarFallback>
												{initials(user.name, user.email)}
											</AvatarFallback>
										</Avatar>
									</DropdownMenuTrigger>
									<DropdownMenuContent align="end" className="w-60">
										{accountMenu}
									</DropdownMenuContent>
								</DropdownMenu>
							) : (
								<Skeleton
									aria-hidden
									className="size-8 shrink-0 rounded-full"
								/>
							)}
							{status && <div className="ml-auto">{status}</div>}
						</div>
					</header>
				) : (
					<header
						className={cn(
							"sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 rounded-t-xl border-b bg-card/80 px-3 pt-[env(safe-area-inset-top)] backdrop-blur",
							headerClassName,
						)}
					>
						<SidebarTrigger />
						<span className="text-sm text-muted-foreground">{app}</span>
						{here && (
							<>
								<ChevronRight className="size-3.5 text-muted-foreground" />
								<span className="text-sm font-medium">{here.label}</span>
							</>
						)}
						{status && <div className="ml-auto">{status}</div>}
					</header>
				)}

				{/* Bottom padding clears the tab bar on phones. */}
				<main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-5 sm:py-8 md:max-w-none md:px-6 md:pb-8">
					{children}
				</main>
			</div>

			<nav
				aria-label="Main"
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

/** The account menu, in the sidebar's footer and, on phones, the top bar. */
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
				<LogOut /> Sign out
			</DropdownMenuItem>
			<DropdownMenuSeparator />
			<DropdownMenuGroup>
				<DropdownMenuLabel>
					<div className="text-xs text-muted-foreground">Version</div>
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
				<h1 className="font-display text-3xl font-semibold tracking-[-0.01em]">
					{title}
				</h1>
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
 * The sign-in screen, in the landing page's look: the form on cream at the
 * left, the meadow painting framed at the right (a band across the top on
 * phones). What it asks for is `children` (a password form, or a button that
 * hands off to the OIDC provider); invites and the MCP consent page use the
 * same frame. Always light, whatever the app's theme: its colours are set
 * here, so the shadcn inputs and buttons inside take them.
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
		<div className="sign-in font-landing grid min-h-svh bg-background text-foreground lg:grid-cols-[minmax(440px,1fr)_1.25fr]">
			<div className="relative m-3 mt-[calc(0.75rem+env(safe-area-inset-top))] h-44 overflow-hidden rounded-3xl bg-[#5b9be0] lg:order-last lg:h-auto lg:rounded-[28px]">
				<picture>
					<source
						type="image/avif"
						srcSet="/sign-in/meadow-960.avif 960w, /sign-in/meadow-1672.avif 1672w"
						sizes="(min-width: 1024px) 56vw, 100vw"
					/>
					<source
						type="image/webp"
						srcSet="/sign-in/meadow-960.webp 960w, /sign-in/meadow-1672.webp 1672w"
						sizes="(min-width: 1024px) 56vw, 100vw"
					/>
					<img
						src="/sign-in/meadow-1280.jpg"
						alt=""
						className="absolute inset-0 size-full object-cover object-[center_75%]"
					/>
				</picture>
				<p className="font-display absolute inset-x-0 top-10 hidden text-center text-[clamp(40px,4.5vw,64px)] leading-[0.95] tracking-[-0.03em] text-balance lg:block">
					Your health,
					<br />
					on home ground.
				</p>
			</div>
			<div className="flex flex-col px-6 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-12 lg:pt-10">
				<span className="font-display flex items-center gap-2.5 text-[27px]">
					<AppIcon className="size-7" />
					{app}
				</span>
				<main className="my-auto w-full max-w-[380px] py-10">
					<h1 className="font-display text-[46px] leading-none tracking-[-0.02em]">
						{title}
					</h1>
					{description ? (
						<p className="mt-3 text-base text-muted-foreground">
							{description}
						</p>
					) : null}
					<div className="mt-8 flex flex-col gap-4">{children}</div>
				</main>
				<p className="text-[13px] text-muted-foreground">
					{app} is open source. Nothing it shows is medical advice.
				</p>
			</div>
		</div>
	);
}
