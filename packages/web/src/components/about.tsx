import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { instanceOptions } from "@/api/instance.query";
import { Group, Row } from "@/components/settings";
import { docsUrl } from "@/lib/docs";
import { bugReportUrl, ideaUrl, releaseUrl } from "@/lib/feedback";

/** A row that opens GitHub. noreferrer: this server's address stays here. */
function LinkRow({ href, children }: { href: string; children: string }) {
	return (
		<a
			href={href}
			target="_blank"
			rel="noreferrer"
			className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 text-sm outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
		>
			<span>{children}</span>
			<ExternalLink aria-hidden className="size-4 text-muted-foreground" />
		</a>
	);
}

/** Which Tillia this is, whether there's a newer one, and where to say more. */
export function About() {
	const { data: instance } = useQuery(instanceOptions);
	return (
		<>
			<Group
				label="Version"
				docs={`${docsUrl("operations")}#update-check`}
				note={
					instance?.updateCheck
						? "Once a day, this server sends tillia.dev its version number to ask for the latest. Those requests are counted; nothing in them is about you."
						: undefined
				}
			>
				<Row label="This server">{instance?.version ?? "\u00a0"}</Row>
				<Row label="Updates">
					{!instance ? (
						"\u00a0"
					) : instance.newVersion ? (
						<a
							href={releaseUrl(instance.newVersion)}
							target="_blank"
							rel="noreferrer"
							className="text-foreground underline underline-offset-4"
						>
							{instance.newVersion} is available
						</a>
					) : instance.updateCheck ? (
						"Checked daily"
					) : (
						"Check is off"
					)}
				</Row>
			</Group>
			<Group
				label="Feedback"
				note="Both open GitHub, where you need an account and anyone can read what you write. Leave out health data, and check screenshots and logs for it."
			>
				<LinkRow href={bugReportUrl(instance?.version)}>Report a bug</LinkRow>
				<LinkRow href={ideaUrl}>Suggest an idea</LinkRow>
			</Group>
		</>
	);
}
