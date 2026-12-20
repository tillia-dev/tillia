/**
 * The name a new account starts with, before onboarding asks: a greeting
 * ("Hi John"), so the first name from the email, not the raw local part.
 */
import { describe, expect, test } from "bun:test";
import { nameFromEmail } from "../src/auth/name";

describe("nameFromEmail", () => {
	test("a first name is capitalised", () => {
		expect(nameFromEmail("me@example.com")).toBe("Me");
	});

	test("first.last in any separator gives the first name only", () => {
		for (const email of [
			"john.doe@example.com",
			"john-doe@example.com",
			"john_doe@example.com",
		])
			expect(nameFromEmail(email)).toBe("John");
	});

	test("a leading separator doesn't leave the name empty", () => {
		expect(nameFromEmail(".john@example.com")).toBe("John");
	});

	test("no usable local part falls back to the whole email", () => {
		expect(nameFromEmail("@example.com")).toBe("@example.com");
	});
});
