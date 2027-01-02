import { t } from "@/i18n";

const notAllowed = () => t("account.withings.notAllowed");

/** What went wrong connecting Withings, by the code the server sends back. */
const callbackErrors = new Map([
	["invalid_state", () => t("account.withings.expired")],
	["wrong_member", () => t("account.withings.wrongMember")],
	["other_account", () => t("account.withings.otherAccount")],
	["internal_error", () => t("account.withings.internalError")],
	["access_denied", notAllowed],
	["invalid_request", notAllowed],
]);

export const withingsErrorMessage = (code: string | undefined) =>
	callbackErrors.get(code ?? "")?.() ?? t("account.withings.unknownError");

/**
 * How the connection ended, from the callback page's address. The router
 * reads `success=true` as a boolean, not as text.
 */
export const withingsResult = (search: Record<string, unknown>) => ({
	success: search.success === true,
	error: typeof search.error === "string" ? search.error : undefined,
});
