const notAllowed =
	"Withings didn't give Tillia access, so nothing was saved. Start again and allow access.";

/** What went wrong connecting Withings, by the code the server sends back. */
const callbackErrors = new Map([
	["invalid_state", "This link has expired. Start the connection again."],
	[
		"wrong_member",
		"This browser isn't signed in to Tillia as the member who started the connection, so nothing was saved. Sign in as that member and start again.",
	],
	[
		"other_account",
		"That's a different Withings account from the one connected, so nothing changed. To switch accounts, remove Withings first.",
	],
	[
		"internal_error",
		"Tillia couldn't finish the connection. Please try again.",
	],
	["access_denied", notAllowed],
	["invalid_request", notAllowed],
]);

export const withingsErrorMessage = (code: string | undefined) =>
	callbackErrors.get(code ?? "") ?? "Something went wrong. Please try again.";

/**
 * How the connection ended, from the callback page's address. The router
 * reads `success=true` as a boolean, not as text.
 */
export const withingsResult = (search: Record<string, unknown>) => ({
	success: search.success === true,
	error: typeof search.error === "string" ? search.error : undefined,
});
