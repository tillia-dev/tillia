import { describe, expect, test } from "bun:test";
import {
	type DocumentFilter,
	MAX_BYTES,
	matchesFilters,
	uploadProblem,
} from "./documents";

const file = (name: string, type: string, size = 1000) => ({
	name,
	type,
	size,
});

describe("upload checks", () => {
	test("PDFs and common photos go through", () => {
		expect(uploadProblem(file("report.pdf", "application/pdf"))).toBeNull();
		expect(uploadProblem(file("scan.jpg", "image/jpeg"))).toBeNull();
		expect(uploadProblem(file("scan.webp", "image/webp"))).toBeNull();
	});

	test("an iPhone HEIC photo says how to fix it, even when the browser gives no type", () => {
		// Desktop browsers often leave HEIC's type empty: the name has to tell.
		expect(uploadProblem(file("IMG_0001.HEIC", ""))).toMatch(/JPEG/);
		expect(uploadProblem(file("photo", "image/heic"))).toMatch(/JPEG/);
	});

	test("other types are refused before upload, with what is accepted", () => {
		expect(uploadProblem(file("notes.docx", "application/msword"))).toMatch(
			/PDF, JPEG, PNG or WebP/,
		);
	});

	test("the server's 10 MB limit, checked here too", () => {
		expect(
			uploadProblem(file("big.pdf", "application/pdf", MAX_BYTES + 1)),
		).toMatch(/10 MB/);
		expect(
			uploadProblem(file("ok.pdf", "application/pdf", MAX_BYTES)),
		).toBeNull();
	});
});

describe("document filters", () => {
	const lab = { kind: "lab", status: "done" };
	const letter = { kind: "letter", status: "needs-review" };
	const queued = { kind: "lab", status: "uploaded" };
	const f = (
		field: DocumentFilter["field"],
		value: string | null,
		negated = false,
	): DocumentFilter => ({ field, value, negated });

	test("a chip with no value yet filters nothing, so adding one never empties the list", () => {
		expect(matchesFilters(lab, [f("kind", null)])).toBe(true);
	});

	test("'is' keeps what matches and 'is not' keeps what doesn't", () => {
		expect(matchesFilters(lab, [f("kind", "lab")])).toBe(true);
		expect(matchesFilters(letter, [f("kind", "lab")])).toBe(false);
		expect(matchesFilters(letter, [f("kind", "lab", true)])).toBe(true);
		expect(matchesFilters(lab, [f("kind", "lab", true)])).toBe(false);
	});

	test("every filter must hold at once", () => {
		const both = [f("kind", "lab"), f("status", "needs-review")];
		expect(matchesFilters(lab, both)).toBe(false);
		expect(matchesFilters({ kind: "lab", status: "needs-review" }, both)).toBe(
			true,
		);
	});

	test("a document still waiting to be read counts as reading", () => {
		expect(matchesFilters(queued, [f("status", "reading")])).toBe(true);
	});
});
