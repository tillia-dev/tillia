import { Link } from "@tanstack/react-router";
import { Cable, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";

/**
 * Nothing measured yet for this part of the app: data only comes from an
 * integration, so the way out is the integrations list in Profile.
 */
export function NoData({
	icon: Icon = Cable,
	title,
	children = "Connect an integration in Profile.",
	className,
}: {
	icon?: LucideIcon;
	title: string;
	children?: React.ReactNode;
	className?: string;
}) {
	return (
		<Empty className={cn("gap-3 rounded-3xl border p-6", className)}>
			<EmptyHeader>
				<EmptyMedia variant="icon">
					<Icon />
				</EmptyMedia>
				<EmptyTitle className="text-base">{title}</EmptyTitle>
				<EmptyDescription>{children}</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				<Button
					variant="outline"
					size="sm"
					nativeButton={false}
					render={
						<Link
							to="/profile"
							search={{ section: "integrations" }}
							hash="integrations"
						/>
					}
				>
					Integrations
				</Button>
			</EmptyContent>
		</Empty>
	);
}
