import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
	ChevronRight,
	KeyRound,
	LogOut,
	Plug,
	User,
	Users,
} from "lucide-react";
import { sessionOptions } from "@/api/session.query";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth";

export const Route = createFileRoute("/_dash/settings/")({
	component: RouteComponent,
});

const SECTIONS = [
	{ to: "/settings/profile", label: "Profile", icon: User },
	{ to: "/settings/access", label: "Access", icon: KeyRound },
	{ to: "/settings/integrations", label: "Integrations", icon: Plug },
	{ to: "/settings/members", label: "Members", icon: Users, owner: true },
] as const;

function RouteComponent() {
	const { data: session } = useQuery(sessionOptions);
	const owner = session?.status === "signed-in" && session.user.owner;

	return (
		<div className="max-w-xl space-y-4">
			<nav aria-label="Settings">
				<ul className="divide-y overflow-hidden rounded-xl border bg-card">
					{SECTIONS.filter((s) => !("owner" in s) || owner).map(
						({ to, label, icon: Icon }) => (
							<li key={to}>
								<Link
									to={to}
									className="flex items-center gap-3 px-4 py-3.5 outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset active:bg-muted"
								>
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
