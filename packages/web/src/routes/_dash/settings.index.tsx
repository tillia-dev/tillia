import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, KeyRound, LogOut, Plug, Users } from "lucide-react";
import { meOptions } from "@/api/me.query";
import { sessionOptions } from "@/api/session.query";
import { initials } from "@/components/app-shell";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_dash/settings/")({
	component: RouteComponent,
});

// Profile stands alone at the top as who you are (initials, name, the email
// you sign in with); the rest
// are one group under it.
const SECTIONS = [
	{ to: "/settings/access", label: "Access", icon: KeyRound },
	{ to: "/settings/integrations", label: "Integrations", icon: Plug },
	{ to: "/settings/members", label: "Members", icon: Users, owner: true },
] as const;

const BOX = "block overflow-hidden rounded-xl border bg-card";
const ROW =
	"flex items-center gap-3 px-4 outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset active:bg-muted";

function RouteComponent() {
	const { data: me } = useQuery(meOptions);
	const { data: session } = useQuery(sessionOptions);
	const owner = session?.status === "signed-in" && session.user.owner;

	return (
		<div className="max-w-xl space-y-4">
			<nav aria-label="Settings" className="space-y-4">
				<Link to="/settings/profile" className={cn(BOX, ROW, "py-3")}>
					<Avatar className="size-11">
						<AvatarFallback>
							{me ? initials(me.name, me.email) : ""}
						</AvatarFallback>
					</Avatar>
					<span className="min-w-0 flex-1">
						<span className="block truncate font-medium">
							{me?.name ?? "Profile"}
						</span>
						<span className="block truncate text-sm text-muted-foreground">
							{me?.email ?? "\u00a0"}
						</span>
					</span>
					<ChevronRight className="size-4 text-muted-foreground" />
				</Link>
				<ul className={cn(BOX, "divide-y")}>
					{SECTIONS.filter((s) => !("owner" in s) || owner).map(
						({ to, label, icon: Icon }) => (
							<li key={to}>
								<Link to={to} className={cn(ROW, "py-3.5")}>
									<Icon className="size-5 text-muted-foreground" />
									<span className="flex-1">{label}</span>
									<ChevronRight className="size-4 text-muted-foreground" />
								</Link>
							</li>
						),
					)}
				</ul>
			</nav>

			<Button
				variant="outline"
				className="h-12 w-full justify-start rounded-xl bg-card px-4 text-destructive"
				onClick={() => void signOut()}
			>
				<LogOut className="size-4" />
				Sign out
			</Button>
			<p className="text-center text-xs text-muted-foreground">
				Tillia - Version {import.meta.env.VITE_GIT_SHA || "dev"}
			</p>
		</div>
	);
}
