import { t } from "@/i18n";
import { fetchInLanguage } from "./hono";

/**
 * The browser half of sign-in (the server half is the api package's
 * src/auth): plain functions around /auth. The session lives in an
 * httpOnly cookie, so there are no tokens here to store or refresh.
 */

/** The signed-in person, as /auth/me returns it. `owner`: local mode's admin. */
export type User = { id: string; email: string; name: string; owner: boolean };

export type SessionState =
	| { status: "signed-in"; user: User }
	| { status: "signed-out" };

/** How this install signs people in: its own passwords, or an OIDC provider. */
export type AuthConfig = { mode: "local" } | { mode: "oidc"; name: string };

/** Who is signed in. Throws on anything but a clear answer (network, 5xx). */
export async function getSession(): Promise<SessionState> {
	const res = await fetchInLanguage("/auth/me", {
		credentials: "same-origin",
		headers: { Accept: "application/json" },
	});
	if (res.status === 200)
		return { status: "signed-in", user: (await res.json()) as User };
	if (res.status === 401) return { status: "signed-out" };
	throw new Error(`/auth/me: ${res.status}`);
}

export async function getAuthConfig(): Promise<AuthConfig> {
	const res = await fetchInLanguage("/auth/config");
	if (!res.ok) throw new Error(`/auth/config: ${res.status}`);
	return (await res.json()) as AuthConfig;
}

/** `?auto=1` (an app launcher's link): go straight to the provider. */
export function wantsAutoSignIn() {
	return new URLSearchParams(location.search).get("auto") === "1";
}

/** Here, minus `auto`: where to come back to after signing in. */
function here() {
	const url = new URL(location.href);
	url.searchParams.delete("auto");
	return url.pathname + url.search + url.hash;
}

/** OIDC mode: leave for the provider; the browser comes back to `returnTo` (default: here). */
export function signIn(returnTo = here()) {
	location.assign(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
}

/** The server's message for a refused request, or a generic one. */
async function failure(res: Response, fallback: string) {
	const body = (await res.json().catch(() => null)) as {
		message?: string;
		error?: string;
	} | null;
	return new Error(body?.message ?? body?.error ?? fallback);
}

const postJson = (path: string, body: unknown) =>
	fetchInLanguage(path, {
		method: "POST",
		credentials: "same-origin",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});

/** Local mode: email and password. Throws with what to tell the person. */
export async function signInWithPassword(email: string, password: string) {
	const res = await postJson("/auth/login", { email, password });
	if (res.status === 429) {
		const minutes = Math.ceil(
			Number(res.headers.get("retry-after") ?? 60) / 60,
		);
		throw new Error(t("account.signIn.tooMany", { minutes }));
	}
	if (!res.ok) throw await failure(res, t("account.signIn.failed"));
}

/** An invite link, while it can still be used: who it is for. */
export async function getInvite(token: string) {
	const res = await fetchInLanguage(
		`/auth/invites/${encodeURIComponent(token)}`,
	);
	if (!res.ok) throw await failure(res, t("account.invite.unusable"));
	return (await res.json()) as { email: string; expiresAt: string };
}

/** Spends an invite link: sets the invitee's name and password and signs them in. */
export async function acceptInvite(
	token: string,
	name: string,
	password: string,
) {
	const res = await postJson(`/auth/invites/${encodeURIComponent(token)}`, {
		name,
		password,
	});
	if (!res.ok) throw await failure(res, t("account.invite.failed"));
}

/** Ends this browser's session. */
export async function signOut() {
	const res = await fetchInLanguage("/auth/logout", {
		method: "POST",
		credentials: "same-origin",
	});
	if (!res.ok) throw new Error(`/auth/logout: ${res.status}`);
	location.assign("/");
}
