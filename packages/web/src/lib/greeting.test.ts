import { describe, expect, test } from "bun:test";
import { greeting } from "./greeting";

describe("greeting", () => {
	// The boundaries are where a wrong comparison shows: 5, 12 and 18 o'clock
	// each start a new part of the day.
	test("follows the time of day", () => {
		expect(greeting("Sam", 5)).toBe("Good morning, Sam");
		expect(greeting("Sam", 11)).toBe("Good morning, Sam");
		expect(greeting("Sam", 12)).toBe("Good afternoon, Sam");
		expect(greeting("Sam", 17)).toBe("Good afternoon, Sam");
		expect(greeting("Sam", 18)).toBe("Good evening, Sam");
		expect(greeting("Sam", 4)).toBe("Good evening, Sam");
	});

	// Before onboarding there may be no name: never "Good morning, ".
	test("leaves the name out when there isn't one", () => {
		expect(greeting(null, 9)).toBe("Good morning");
		expect(greeting("  ", 9)).toBe("Good morning");
	});
});
