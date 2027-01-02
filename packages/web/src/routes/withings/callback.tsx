import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { Check, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { t } from "@/i18n";
import { WITHINGS_RETURN_KEY } from "@/lib/onboarding";
import { withingsErrorMessage, withingsResult } from "@/lib/withings";

export const Route = createFileRoute("/withings/callback")({
	validateSearch: withingsResult,
	component: RouteComponent,
});

function RouteComponent() {
	const { success, error } = Route.useSearch();
	// Started from onboarding: back to its integrations step, read once.
	const [fromOnboarding] = useState(() => {
		const from = sessionStorage.getItem(WITHINGS_RETURN_KEY);
		sessionStorage.removeItem(WITHINGS_RETURN_KEY);
		return from === "/onboarding";
	});
	if (fromOnboarding && success)
		return (
			<Navigate to="/onboarding" search={{ step: "integrations" }} replace />
		);

	return (
		<div className="flex min-h-screen items-center justify-center p-6">
			<Card className="w-full max-w-sm">
				<CardHeader className="text-center">
					<div className="flex justify-center">
						{success ? (
							<Check className="size-8 text-good" />
						) : (
							<X className="size-8 text-destructive" />
						)}
					</div>
					<CardTitle className="title-section">
						{success
							? t("account.withings.connected")
							: t("account.withings.failed")}
					</CardTitle>
					<CardDescription>
						{success
							? t("account.withings.linked")
							: withingsErrorMessage(error)}
					</CardDescription>
				</CardHeader>
				<CardContent />
				<CardFooter className="justify-center">
					{fromOnboarding ? (
						<Button
							render={
								<Link to="/onboarding" search={{ step: "integrations" }} />
							}
						>
							{t("account.withings.backToSetup")}
						</Button>
					) : (
						<Button
							nativeButton={false}
							render={<Link to="/settings/integrations" />}
						>
							{t("account.withings.backToIntegrations")}
						</Button>
					)}
				</CardFooter>
			</Card>
		</div>
	);
}
