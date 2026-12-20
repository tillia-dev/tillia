import { ExternalLink, type LucideIcon, ScanText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import { type DocsPage, docsUrl } from "@/lib/docs";
import { cn } from "@/lib/utils";

/**
 * A feature this install hasn't set up: what it does, and a link to its setup
 * page. Setting it up is for whoever runs the server, who may not be the
 * person reading (OIDC mode has no owner), so the copy asks, never assumes.
 */
export function NotSetUp({
	icon: Icon,
	title,
	children,
	action,
	page,
	className,
}: {
	icon: LucideIcon;
	title: string;
	children: React.ReactNode;
	/** The link's label: "Set up …". */
	action: string;
	page: DocsPage;
	className?: string;
}) {
	return (
		<Empty className={cn("gap-3 border p-6", className)}>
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
					render={<a href={docsUrl(page)} target="_blank" rel="noreferrer" />}
				>
					{action}
					<ExternalLink />
				</Button>
			</EmptyContent>
		</Empty>
	);
}

/**
 * Documents without a reading service: uploads are still kept, so this sits
 * where the reading would show, never in the way of adding a file.
 */
export function ReadingNotSetUp({ className }: { className?: string }) {
	return (
		<NotSetUp
			icon={ScanText}
			title="Reading documents isn't set up here"
			action="Set up document reading"
			page="features/documents"
			className={className}
		>
			Your files are kept and you can open them any time. To have them read,
			with blood test values pulled out, ask whoever runs this Tillia to connect
			an AI service.
		</NotSetUp>
	);
}
