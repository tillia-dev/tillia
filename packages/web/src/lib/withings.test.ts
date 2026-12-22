/**
 * The callback page is all a member sees when a connection is refused, so
 * each refusal has to say what to do about it rather than show a code.
 */
import { expect, test } from "bun:test";
import { defaultParseSearch } from "@tanstack/react-router";
import { withingsErrorMessage, withingsResult } from "./withings";

test("wrong member: says to sign in as whoever started, and that nothing was saved", () => {
	const words = withingsErrorMessage("wrong_member");
	expect(words).toContain("isn't signed in to Tillia as the member");
	expect(words).toContain("nothing was saved");
});

test("other account: says nothing changed, and to remove Withings to switch", () => {
	const words = withingsErrorMessage("other_account");
	expect(words).toContain("different Withings account");
	expect(words).toContain("remove Withings first");
});

test("a code it doesn't know gets the general words, not the code", () => {
	for (const code of ["surprise", "toString", undefined])
		expect(withingsErrorMessage(code)).toBe(
			"Something went wrong. Please try again.",
		);
});

// Read the way the router hands it over: compared with the text "true", every
// connection that worked was announced as failed.
test("the server's success and error redirects are read as such", () => {
	const read = (query: string) => withingsResult(defaultParseSearch(query));
	expect(read("?success=true")).toEqual({ success: true, error: undefined });
	expect(read("?error=wrong_member&success=false")).toEqual({
		success: false,
		error: "wrong_member",
	});
});
