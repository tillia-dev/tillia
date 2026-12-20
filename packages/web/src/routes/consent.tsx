import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { sessionOptions } from "@/api/session.query";
import { SignInScreen } from "@/components/app-shell";
import { BrandMark } from "@/components/brand-mark";
import { FormError, SignIn } from "@/components/sign-in";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/brand";

/**
 * An MCP client asks to use tillia as the signed-in person (the server's
 * /oauth/authorize checked the request and sent the browser here with it).
 * Signed out, the sign-in comes first, then the question.
 */
export const Route = createFileRoute("/consent")({
	component: Consent,
});

type Request = { client: string; redirectTo: string };

function Consent() {
	const { data: session } = useQuery(sessionOptions);
	const query = location.search.slice(1);
	const request = useQuery({
		queryKey: ["consent", query],
		enabled: session?.status === "signed-in",
		retry: false,
		queryFn: async () => {
			const res = await fetch(`/oauth/consent?${query}`, {
				credentials: "same-origin",
			});
			const body = (await res.json()) as Request & { message?: string };
			if (!res.ok)
				throw new Error(body.message ?? "This request can't be allowed");
			return body;
		},
	});
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string>();

	if (session?.status === "signed-out")
		return (
			<SignIn
				description={`An app wants to use your ${APP_NAME} data. Sign in first.`}
			/>
		);

	const decide = async (allow: boolean) => {
		setPending(true);
		setError(undefined);
		try {
			const res = await fetch("/oauth/consent", {
				method: "POST",
				credentials: "same-origin",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ query, allow }),
			});
			const body = (await res.json()) as {
				redirect?: string;
				message?: string;
			};
			if (!res.ok || !body.redirect)
				throw new Error(body.message ?? "Couldn't answer the app");
			location.assign(body.redirect);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Couldn't answer the app");
			setPending(false);
		}
	};

	return (
		<SignInScreen
			app={APP_NAME}
			icon={BrandMark}
			title={request.data ? `Allow ${request.data.client}?` : "Allow this app?"}
			description={
				session?.status === "signed-in"
					? `Signed in as ${session.user.email}.`
					: undefined
			}
		>
			{request.isError ? (
				<FormError>{request.error.message}</FormError>
			) : request.data ? (
				<>
					<p className="text-sm text-muted-foreground">
						It will read and change your health data in {APP_NAME} (every MCP
						tool, as you), until you sign it out. It goes back to{" "}
						<span className="font-medium text-foreground">
							{request.data.redirectTo}
						</span>
						.
					</p>
					<FormError>{error}</FormError>
					<div className="flex gap-2">
						<Button
							variant="outline"
							className="flex-1"
							size="lg"
							disabled={pending}
							onClick={() => decide(false)}
						>
							Deny
						</Button>
						<Button
							className="flex-1"
							size="lg"
							disabled={pending}
							onClick={() => decide(true)}
						>
							Allow
						</Button>
					</div>
				</>
			) : null}
		</SignInScreen>
	);
}
