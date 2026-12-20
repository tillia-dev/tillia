import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { SignInScreen } from "@/components/app-shell";
import { BrandMark } from "@/components/brand-mark";
import { Field, FormError } from "@/components/sign-in";
import { Button } from "@/components/ui/button";
import { acceptInvite, getInvite } from "@/lib/auth";
import { APP_NAME } from "@/lib/brand";

/** Local mode: the link the owner sent. The invitee sets a name and password, and is in. */
export const Route = createFileRoute("/invite/$token")({
	component: Invite,
});

const MIN_PASSWORD = 10;

function Invite() {
	const { token } = Route.useParams();
	const queryClient = useQueryClient();
	const navigate = useNavigate();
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
			setError("The passwords don't match");
			return;
		}
		setPending(true);
		setError(undefined);
		try {
			await acceptInvite(token, String(form.get("name")), password);
			await queryClient.invalidateQueries({ queryKey: ["session"] });
			await navigate({ to: "/home", replace: true });
		} catch (err) {
			setError(
				err instanceof Error ? err.message : "Couldn't accept the invite",
			);
			setPending(false);
		}
	};

	return (
		<SignInScreen
			app={APP_NAME}
			icon={BrandMark}
			title={`Join ${APP_NAME}`}
			description={
				invite.data ? `Set up the account for ${invite.data.email}.` : undefined
			}
		>
			{invite.isError ? (
				<FormError>{invite.error.message}</FormError>
			) : invite.data ? (
				<form onSubmit={submit} className="flex flex-col gap-4">
					<Field id="name" label="Your name" autoComplete="name" required />
					<Field
						id="password"
						label="Password"
						type="password"
						autoComplete="new-password"
						minLength={MIN_PASSWORD}
						required
					/>
					<Field
						id="confirm"
						label="Password, again"
						type="password"
						autoComplete="new-password"
						minLength={MIN_PASSWORD}
						required
					/>
					<p className="text-xs text-muted-foreground">
						At least {MIN_PASSWORD} characters.
					</p>
					<FormError>{error}</FormError>
					<Button type="submit" className="w-full" size="lg" disabled={pending}>
						{pending ? "Joining…" : "Join"}
					</Button>
				</form>
			) : null}
		</SignInScreen>
	);
}
