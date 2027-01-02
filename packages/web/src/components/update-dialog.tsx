import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { instanceOptions } from "@/api/instance.query";
import { authConfigOptions, sessionOptions } from "@/api/session.query";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { t } from "@/i18n";
import { docsUrl } from "@/lib/docs";
import { releaseUrl } from "@/lib/feedback";
import {
	hearsOfUpdates,
	ignoreUpdate,
	updateIgnored,
} from "@/lib/update-notice";

/**
 * Says a newer release is out when the app opens. Closing it any way ignores
 * it for a week in this browser. Not over Settings: that is a dialog itself on
 * a wider screen, and its About page says the same.
 */
export function UpdateDialog({ path }: { path: string }) {
	const { data: session } = useQuery(sessionOptions);
	const { data: auth } = useQuery(authConfigOptions);
	const user = session?.status === "signed-in" ? session.user : undefined;
	const { data: instance } = useQuery({
		...instanceOptions,
		enabled: hearsOfUpdates(user, auth),
	});
	// Closed in this tab. Storage is read at each render as well: another tab
	// may have ignored it since, and a browser can refuse to store it at all.
	const [closed, setClosed] = useState(false);
	// Opening focuses the message, so no ring lands on its first link.
	const popup = useRef<HTMLDivElement>(null);

	if (
		!hearsOfUpdates(user, auth) ||
		!instance?.newVersion ||
		path.startsWith("/settings")
	)
		return null;

	return (
		<Dialog
			open={!closed && !updateIgnored()}
			onOpenChange={(open) => {
				if (open) return;
				ignoreUpdate();
				setClosed(true);
			}}
		>
			<DialogContent ref={popup} initialFocus={popup} showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>
						{t("account.update.title", { version: instance.newVersion })}
					</DialogTitle>
					<DialogDescription>
						{t("account.update.running", { version: instance.version })}{" "}
						<a
							href={releaseUrl(instance.newVersion)}
							target="_blank"
							rel="noreferrer"
						>
							{t("account.update.whatsNew")}
						</a>
					</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<DialogClose render={<Button variant="outline" />}>
						{t("account.update.ignore")}
					</DialogClose>
					<Button
						nativeButton={false}
						render={
							<a
								href={`${docsUrl("operations")}#upgrades`}
								target="_blank"
								rel="noreferrer"
							/>
						}
					>
						{t("account.update.howTo")}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
