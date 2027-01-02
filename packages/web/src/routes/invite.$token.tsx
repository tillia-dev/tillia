import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { SignInScreen } from "@/components/app-shell";
import { BrandMark } from "@/components/brand-mark";
import { Field, FormError } from "@/components/sign-in";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { acceptInvite, getInvite } from "@/lib/auth";
import { APP_NAME } from "@/lib/brand";

/** Local mode: the link the owner sent. The invitee sets a name and password, and is in. */
export const Route = createFileRoute("/invite/$token")({
	component: Invite,
});

const MIN_PASSWORD = 10;

function Invite() {
	const { token } = Route.useParams();
	const invite = useQuery({
		queryKey: ["invite", token],
		queryFn: () => getInvite(token),
		retry: false,
	});
	const [error, setError] = useState<string>();
	const [pending, setPending] = useState(false);

	const submit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const form = new FormData(e.currentTarget);
		const password = String(form.get("password"));
		if (password !== String(form.get("confirm"))) {
			setError(t("account.invite.mismatch"));
			return;
		}
		setPending(true);
		setError(undefined);
		try {
			await acceptInvite(token, String(form.get("name")), password);
			// Afresh: nothing a previous member left in memory comes along.
			location.replace("/home");
		} catch (err) {
			setError(err instanceof Error ? err.message : t("account.invite.failed"));
			setPending(false);
		}
	};

	return (
		<SignInScreen
			app={APP_NAME}
			icon={BrandMark}
			title={t("account.invite.title", { app: APP_NAME })}
			description={
				invite.data
					? t("account.invite.description", { email: invite.data.email })
					: undefined
			}
		>
			{invite.isError ? (
				<FormError>{invite.error.message}</FormError>
			) : invite.data ? (
				<form onSubmit={submit} className="flex flex-col gap-4">
					<Field
						id="name"
						label={t("account.invite.name")}
						autoComplete="name"
						required
					/>
					<Field
						id="password"
						label={t("account.password")}
						type="password"
						autoComplete="new-password"
						minLength={MIN_PASSWORD}
						required
					/>
					<Field
						id="confirm"
						label={t("account.invite.passwordAgain")}
						type="password"
						autoComplete="new-password"
						minLength={MIN_PASSWORD}
						required
					/>
					<p className="text-xs text-muted-foreground">
						{t("account.invite.minimum", { n: MIN_PASSWORD })}
					</p>
					<FormError>{error}</FormError>
					<Button type="submit" className="w-full" size="lg" disabled={pending}>
						{pending ? t("account.invite.pending") : t("account.invite.submit")}
					</Button>
				</form>
			) : null}
		</SignInScreen>
	);
}
