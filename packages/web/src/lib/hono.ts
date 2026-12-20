import type { AppType } from "@tillia/api";
import { hc } from "hono/client";

let signedOut = () => {};

/**
 * Runs when /api answers 401: the session expired or was revoked while the
 * page was open. Every 401 there means "not signed in" (the server's
 * requireUser), so the app can drop back to sign-in instead of waiting on
 * queries that will never succeed.
 */
export function onSignedOut(handler: () => void) {
	signedOut = handler;
}

/** `fetch`, telling onSignedOut's handler about a 401. For calls outside `client`. */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit) {
	const res = await fetch(input, init);
	if (res.status === 401) signedOut();
	return res;
}

// Same origin as the page: the session cookie goes along by itself.
export const client = hc<AppType>("/", { fetch: apiFetch });
