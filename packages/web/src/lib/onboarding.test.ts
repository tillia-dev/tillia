/**
 * The redirect into first-run onboarding. Sending a member who finished it
 * back there would trap them in setup; not sending a new one leaves them on
 * an empty dashboard with nothing connected.
 */
import { describe, expect, test } from "bun:test";
import { onboardingRedirect } from "./onboarding";

describe("onboardingRedirect", () => {
	test("a member who hasn't finished onboarding is sent to it", () => {
		expect(onboardingRedirect({ onboardedAt: null })).toBe("/onboarding");
	});

	test("a member who finished (or skipped) it stays on the dashboard", () => {
		expect(
			onboardingRedirect({ onboardedAt: "2026-12-19T10:00:00.000Z" }),
		).toBeNull();
	});

	test("nobody is redirected before their profile has loaded", () => {
		expect(onboardingRedirect(undefined)).toBeNull();
	});
});
