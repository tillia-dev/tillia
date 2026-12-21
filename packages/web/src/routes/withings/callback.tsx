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
import { WITHINGS_RETURN_KEY } from "@/lib/onboarding";

export const Route = createFileRoute("/withings/callback")({
	validateSearch: (search: Record<string, unknown>) => ({
		success: search.success === "true",
		error: typeof search.error === "string" ? search.error : undefined,
	}),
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
							<Check className="size-8 text-green-600" />
						) : (
							<X className="size-8 text-destructive" />
						)}
					</div>
					<CardTitle>
						{success ? "Withings connected" : "Connection failed"}
					</CardTitle>
					<CardDescription>
						{success
							? "Your Withings account has been linked successfully."
							: error
								? `Something went wrong (${error}). Please try again.`
								: "Something went wrong. Please try again."}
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
							Back to setup
						</Button>
					) : (
						<Button
							nativeButton={false}
							render={<Link to="/settings/integrations" />}
						>
							Back to integrations
						</Button>
					)}
				</CardFooter>
			</Card>
		</div>
	);
}
