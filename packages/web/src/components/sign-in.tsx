import { useQuery } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { authConfigOptions } from "@/api/session.query";
import { SignInScreen } from "@/components/app-shell";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/i18n";
import { signIn, signInWithPassword, wantsAutoSignIn } from "@/lib/auth";
import { APP_NAME } from "@/lib/brand";

/** A labelled input, as every sign-in form here lays them out. */
export function Field({
	id,
	label,
	...props
}: { id: string; label: ReactNode } & React.ComponentProps<typeof Input>) {
	return (
		<div className="flex flex-col gap-2">
			<Label htmlFor={id}>{label}</Label>
			<Input id={id} name={id} {...props} />
		</div>
	);
}

export function FormError({ children }: { children: ReactNode }) {
	return children ? (
		<p role="alert" className="text-sm text-destructive">
			{children}
		</p>
	) : null;
}

/**
 * Local mode: email and password. Signed in, the page loads afresh: a session
 * that expired leaves the last member's data and design in memory, and the
 * next to sign in here may be someone else.
 */
function PasswordForm() {
	const [error, setError] = useState<string>();
	const [pending, setPending] = useState(false);

	const submit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const form = new FormData(e.currentTarget);
		setPending(true);
		setError(undefined);
		try {
			await signInWithPassword(
				String(form.get("email")),
				String(form.get("password")),
			);
			location.reload();
		} catch (err) {
			setError(err instanceof Error ? err.message : t("account.signIn.failed"));
			setPending(false);
		}
	};

	return (
		<form onSubmit={submit} className="flex flex-col gap-4">
			<Field
				id="email"
				label={t("account.email")}
				type="email"
				autoComplete="username"
				required
			/>
			<Field
				id="password"
				label={t("account.password")}
				type="password"
				autoComplete="current-password"
				required
			/>
			<FormError>{error}</FormError>
			<Button type="submit" className="w-full" size="lg" disabled={pending}>
				{pending ? t("account.signIn.pending") : t("account.signIn.submit")}
			</Button>
		</form>
	);
}

/** OIDC mode: one button to the provider (straight away with `?auto=1`). */
function ProviderButton({ name }: { name: string }) {
	const auto = wantsAutoSignIn();
	const [pending, setPending] = useState(auto);
	useEffect(() => {
		if (auto) signIn();
	}, [auto]);
	return (
		<Button
			className="w-full"
			size="lg"
			disabled={pending}
			onClick={() => {
				setPending(true);
				signIn();
			}}
		>
			{pending
				? t("account.signIn.redirecting")
				: t("account.signIn.continueWith", { provider: name })}
		</Button>
	);
}

/** The sign-in screen for whichever mode this install runs. */
export function SignIn({ description }: { description?: ReactNode }) {
	const { data: config, isError } = useQuery(authConfigOptions);
	return (
		<SignInScreen
			app={APP_NAME}
			icon={BrandMark}
			title={t("account.signIn.title")}
			description={
				description ??
				(config?.mode === "oidc"
					? t("account.signIn.withProvider", {
							app: APP_NAME,
							provider: config.name,
						})
					: config?.mode === "local"
						? t("account.signIn.withAccount")
						: undefined)
			}
		>
			{isError ? (
				<FormError>
					{t("account.signIn.unreachable", { app: APP_NAME })}
				</FormError>
			) : config?.mode === "local" ? (
				<PasswordForm />
			) : config?.mode === "oidc" ? (
				<ProviderButton name={config.name} />
			) : null}
		</SignInScreen>
	);
}
