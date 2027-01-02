/**
 * The update message interrupts, so it has to reach whoever can update and
 * leave everyone else alone, and ignoring it has to last a week, not forever.
 */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { hearsOfUpdates, ignoreUpdate, updateIgnored } from "./update-notice";

const NOW = Date.parse("2027-01-01T09:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const real = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

function storage(value: unknown) {
	Object.defineProperty(globalThis, "localStorage", {
		configurable: true,
		get: () => {
			if (value instanceof Error) throw value;
			return value;
		},
	});
}

beforeEach(() => {
	const kept = new Map<string, string>();
	storage({
		getItem: (key: string) => kept.get(key) ?? null,
		setItem: (key: string, value: string) => void kept.set(key, value),
	});
});

afterEach(() => {
	if (real) Object.defineProperty(globalThis, "localStorage", real);
	else Reflect.deleteProperty(globalThis, "localStorage");
});

test("shows until ignored, then stays away for 7 days and comes back", () => {
	expect(updateIgnored(NOW)).toBe(false);
	ignoreUpdate(NOW);
	expect(updateIgnored(NOW)).toBe(true);
	expect(updateIgnored(NOW + 7 * DAY - 1)).toBe(true);
	expect(updateIgnored(NOW + 7 * DAY)).toBe(false);
});

test("a browser that refuses storage still opens the app", () => {
	storage(new Error("SecurityError"));
	expect(() => ignoreUpdate(NOW)).not.toThrow();
	expect(updateIgnored(NOW)).toBe(false);
});

test("only whoever can update is interrupted", () => {
	const user = { id: "1", email: "ada@example.com", name: "Ada", owner: false };
	const oidc = { mode: "oidc", name: "SSO" } as const;
	expect(hearsOfUpdates({ ...user, owner: true }, { mode: "local" })).toBe(
		true,
	);
	expect(hearsOfUpdates(user, { mode: "local" })).toBe(false);
	// Nobody is the owner here: silence would mean no one ever hears.
	expect(hearsOfUpdates(user, oidc)).toBe(true);
	// Not known yet: wait, rather than flash it at the wrong person.
	expect(hearsOfUpdates(user, undefined)).toBe(false);
	expect(hearsOfUpdates(undefined, oidc)).toBe(false);
});
