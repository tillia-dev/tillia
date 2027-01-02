import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { instanceOptions } from "@/api/instance.query";
import { sessionOptions } from "@/api/session.query";
import { usageReportOptions, useAllowUsageReport } from "@/api/usage.query";
import { Group, Row } from "@/components/settings";
import { Switch } from "@/components/ui/switch";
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

/** The owner's say over the daily usage report, with the report to read. */
function UsageReport() {
	const { data: session } = useQuery(sessionOptions);
	const owner = session?.status === "signed-in" && session.user.owner;
	const { data: usage } = useQuery({ ...usageReportOptions, enabled: owner });
	const allow = useAllowUsageReport();
	// Asked again: an owner who used this tab before leaves their answer cached.
	if (!owner || !usage) return null;
	return (
		<Group
			label={t("account.about.usage")}
			docs={`${docsUrl("operations")}#usage-report`}
			note={
				allow.isError
					? t("account.couldntSave")
					: usage.doNotTrack
						? t("account.about.usageDoNotTrack")
						: t("account.about.usageNote")
			}
		>
			<div className="flex items-center justify-between gap-6 px-4 py-3">
				<div className="min-w-0">
					<label htmlFor="usage-report" className="text-sm font-medium">
						{t("account.about.usageSwitch")}
					</label>
					<p
						id="usage-report-what"
						className="text-sm text-pretty text-muted-foreground"
					>
						{t("account.about.usageAbout")}
					</p>
				</div>
				<Switch
					id="usage-report"
					aria-describedby="usage-report-what"
					checked={allow.isPending ? allow.variables : usage.on === true}
					disabled={usage.doNotTrack || allow.isPending}
					onCheckedChange={(on) => allow.mutate(on)}
				/>
			</div>
			<details className="px-4 py-3 text-sm">
				<summary className="cursor-pointer">
					{t("account.about.usageToday")}
				</summary>
				<pre className="overflow-x-auto pt-3 text-xs text-muted-foreground">
					{JSON.stringify(usage.report, null, 2)}
				</pre>
			</details>
		</Group>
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
				note={
					instance?.updateCheck
						? t(
								instance.doNotTrack
									? "account.about.checkNoteUncounted"
									: "account.about.checkNote",
							)
						: undefined
				}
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
			<UsageReport />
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
