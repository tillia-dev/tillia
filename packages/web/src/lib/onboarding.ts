/**
 * Where first-run onboarding sends people. A member who hasn't finished it
 * (no `onboardedAt`) goes to /onboarding from the dashboard; one who has,
 * or whose profile hasn't loaded yet, stays where they are, so nobody
 * established is bounced through setup by a slow request.
 */
export function onboardingRedirect(
	me: { onboardedAt: string | null } | undefined,
): "/onboarding" | null {
	if (!me) return null;
	return me.onboardedAt ? null : "/onboarding";
}

/**
 * Withings' sign-in leaves the app; this remembers that onboarding started
 * it, so its callback page brings the member back to the integrations step
 * rather than to Settings.
 */
export const WITHINGS_RETURN_KEY = "tillia:withings-return";
