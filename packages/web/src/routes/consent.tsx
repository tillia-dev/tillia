import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { sessionOptions } from "@/api/session.query";
import { SignInScreen } from "@/components/app-shell";
import { BrandMark } from "@/components/brand-mark";
import { FormError, SignIn } from "@/components/sign-in";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { APP_NAME } from "@/lib/brand";
import { fetchInLanguage } from "@/lib/hono";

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
			const res = await fetchInLanguage(`/oauth/consent?${query}`, {
				credentials: "same-origin",
			});
			const body = (await res.json()) as Request & { message?: string };
			if (!res.ok)
				throw new Error(body.message ?? t("account.consent.refused"));
			return body;
		},
	});
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string>();

	if (session?.status === "signed-out")
		return (
			<SignIn
				description={t("account.consent.signInFirst", { app: APP_NAME })}
			/>
		);

	const decide = async (allow: boolean) => {
		setPending(true);
		setError(undefined);
		try {
			const res = await fetchInLanguage("/oauth/consent", {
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
				throw new Error(body.message ?? t("account.consent.failed"));
			location.assign(body.redirect);
		} catch (err) {
			setError(
				err instanceof Error ? err.message : t("account.consent.failed"),
			);
			setPending(false);
		}
	};

	return (
		<SignInScreen
			app={APP_NAME}
			icon={BrandMark}
			title={
				request.data
					? t("account.consent.title", { client: request.data.client })
					: t("account.consent.titleUnknown")
			}
			description={
				session?.status === "signed-in"
					? t("account.consent.signedInAs", { email: session.user.email })
					: undefined
			}
		>
			{request.isError ? (
				<FormError>{request.error.message}</FormError>
			) : request.data ? (
				<>
					<p className="text-sm text-muted-foreground">
						{t.rich("account.consent.what", {
							app: APP_NAME,
							redirectTo: request.data.redirectTo,
							to: (chunks) => (
								<span className="font-medium text-foreground">{chunks}</span>
							),
						})}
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
							{t("account.consent.deny")}
						</Button>
						<Button
							className="flex-1"
							size="lg"
							disabled={pending}
							onClick={() => decide(true)}
						>
							{t("account.consent.allow")}
						</Button>
					</div>
				</>
			) : null}
		</SignInScreen>
	);
}
