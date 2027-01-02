import type { AuthConfig, User } from "@/lib/auth";

/** Until when this browser has ignored the update message (ms since 1970). */
const IGNORED_UNTIL = "tillia:update-ignored-until";
const WEEK = 7 * 24 * 60 * 60 * 1000;

// Storage can be refused (a private window, blocked site data). The message
// then comes back with the next load, which is better than never.
export function updateIgnored(now = Date.now()) {
	try {
		return Number(localStorage.getItem(IGNORED_UNTIL)) > now;
	} catch {
		return false;
	}
}

export function ignoreUpdate(now = Date.now()) {
	try {
		localStorage.setItem(IGNORED_UNTIL, String(now + WEEK));
	} catch {}
}

/**
 * Who to interrupt: the owner, as nobody else can update the server. An OIDC
 * install has no owner Tillia knows of, so there it's everyone.
 */
export const hearsOfUpdates = (
	user: User | undefined,
	auth: AuthConfig | undefined,
) => Boolean(user && (user.owner || auth?.mode === "oidc"));
