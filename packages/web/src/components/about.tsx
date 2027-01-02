import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { instanceOptions } from "@/api/instance.query";
import { Group, Row } from "@/components/settings";
import { t } from "@/i18n";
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
				label={t("account.version")}
				docs={`${docsUrl("operations")}#update-check`}
				note={instance?.updateCheck ? t("account.about.checkNote") : undefined}
			>
				<Row label={t("account.about.thisServer")}>
					{instance?.version ?? "\u00a0"}
				</Row>
				<Row label={t("account.about.updates")}>
					{!instance ? (
						"\u00a0"
					) : instance.newVersion ? (
						<a
							href={releaseUrl(instance.newVersion)}
							target="_blank"
							rel="noreferrer"
							className="text-foreground underline underline-offset-4"
						>
							{t("account.about.available", { version: instance.newVersion })}
						</a>
					) : instance.updateCheck ? (
						t("account.about.checkedDaily")
					) : (
						t("account.about.checkOff")
					)}
				</Row>
			</Group>
			<Group
				label={t("account.about.feedback")}
				note={t("account.about.feedbackNote")}
			>
				<LinkRow href={bugReportUrl(instance?.version)}>
					{t("account.about.reportBug")}
				</LinkRow>
				<LinkRow href={ideaUrl}>{t("account.about.suggestIdea")}</LinkRow>
			</Group>
		</>
	);
}
