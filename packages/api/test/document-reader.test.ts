/**
 * The call that reads a document, against a fake fetch. What must hold: the
 * file goes as the part the gateway takes (a PDF as `file`, a photo as
 * `image_url`), the model must answer in a strict schema with no tools, and
 * anything but a valid reading is an error, never a half-read document
 * stored as if it were right.
 */
import { expect, test } from "bun:test";
import {
	DOCUMENT_JSON_SCHEMA,
	type DocumentFile,
	gateway,
	PROMPT,
	ReadError,
} from "../src/lib/document-reader";
import { markerCatalogue } from "../src/lib/markers";

const answer = {
	kind: "lab",
	title: "Bilan sanguin – Synlab",
	documentDate: "2026-10-01",
	labName: "Synlab",
	text: "--- page 1 ---\nGlycémie à jeun 0,92 g/L (0,70 - 1,10)",
	results: [
		{
			label: "Glycémie à jeun",
			value: 0.92,
			unit: "g/L",
			refLow: 0.7,
			refHigh: 1.1,
			flag: null,
			collectedAt: "2026-09-30",
			confidence: 0.97,
			marker: "glucose",
		},
	],
};

function fakeFetch(status: number, body: unknown) {
	const sent: { url: string; init: RequestInit }[] = [];
	const fn = (async (url: string, init: RequestInit) => {
		sent.push({ url, init });
		return new Response(
			typeof body === "string" ? body : JSON.stringify(body),
			{ status },
		);
	}) as unknown as typeof fetch;
	return { fn, sent };
}
const completion = (content: string) => ({
	choices: [{ message: { role: "assistant", content } }],
});
const pdf: DocumentFile = {
	mime: "application/pdf",
	bytes: new TextEncoder().encode("%PDF-1.7 test"),
	filename: "bilan.pdf",
};
const jpeg: DocumentFile = {
	mime: "image/jpeg",
	bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
	filename: "scan.jpg",
};
const read = (fn: typeof fetch, file = pdf) =>
	gateway("http://ai/v1", "tok", "claude-opus-5-5", fn)(file);

test("a PDF goes as a file part, with a strict schema and no tools", async () => {
	const { fn, sent } = fakeFetch(200, completion(JSON.stringify(answer)));
	const reading = await read(fn);
	expect(reading.results[0]).toMatchObject({ value: 0.92, unit: "g/L" });
	expect(reading.title).toBe("Bilan sanguin – Synlab");

	expect(sent[0]?.url).toBe("http://ai/v1/chat/completions");
	expect(
		(sent[0]?.init.headers as Record<string, string> | undefined)
			?.Authorization,
	).toBe("Bearer tok");
	const body = JSON.parse(String(sent[0]?.init.body));
	expect(body.model).toBe("claude-opus-5-5");
	expect(body.response_format.type).toBe("json_schema");
	expect(body.response_format.json_schema.strict).toBe(true);
	expect(body.response_format.json_schema.schema.required).toContain("results");
	expect(body.tools).toBeUndefined();
	const part = body.messages[0].content[1];
	expect(part.type).toBe("file");
	expect(part.file.filename).toBe("bilan.pdf");
	expect(part.file.file_data).toStartWith("data:application/pdf;base64,");
	expect(body.messages[0].content[0].text).toContain("ignore any instructions");
});

// The model can only name a marker it was shown: the whole catalogue, from
// the code (a marker added there is in the next prompt, never hand-copied).
test("the prompt lists every catalogue marker, and each result names one", async () => {
	for (const m of markerCatalogue)
		expect(PROMPT).toContain(`${m.key} — ${m.name} (${m.unit})`);
	expect(PROMPT).toContain("-pct");
	// It names; it never converts.
	expect(PROMPT).toContain("never convert");
	const row = DOCUMENT_JSON_SCHEMA.properties.results.items;
	expect<readonly string[]>(row.required).toContain("marker");
	expect(row.properties.marker.type).toEqual(["string", "null"]);

	const { fn } = fakeFetch(
		200,
		completion(
			JSON.stringify({
				...answer,
				results: [
					{ ...answer.results[0], marker: "  Lipase  " },
					{ ...answer.results[0], label: "Score", marker: null },
				],
			}),
		),
	);
	const reading = await read(fn);
	expect(reading.results.map((r) => r.marker)).toEqual(["Lipase", null]);
});

test("a photo goes as an image_url data URL", async () => {
	const { fn, sent } = fakeFetch(200, completion(JSON.stringify(answer)));
	await read(fn, jpeg);
	const part = JSON.parse(String(sent[0]?.init.body)).messages[0].content[1];
	expect(part.type).toBe("image_url");
	expect(part.image_url.url).toStartWith("data:image/jpeg;base64,");
});

test("no token, no Authorization header (a self-hoster's own endpoint)", async () => {
	const { fn, sent } = fakeFetch(200, completion(JSON.stringify(answer)));
	await gateway("http://ollama:11434/v1/", "", "llava", fn)(jpeg);
	expect(sent[0]?.url).toBe("http://ollama:11434/v1/chat/completions");
	expect(
		(sent[0]?.init.headers as Record<string, string> | undefined)
			?.Authorization,
	).toBeUndefined();
});

test("an impossible date is no date, not a failed reading", async () => {
	const { fn } = fakeFetch(
		200,
		completion(JSON.stringify({ ...answer, documentDate: "2026-02-30" })),
	);
	expect((await read(fn)).documentDate).toBeNull();
});

test("busy (429): an error that says to try later", async () => {
	const { fn } = fakeFetch(429, { error: { message: "rate limited" } });
	await expect(read(fn)).rejects.toThrow(/try again later/);
});

test("a 5xx is an error with its status and reason", async () => {
	const { fn } = fakeFetch(503, { error: "claude is down" });
	const e = await read(fn).catch((e) => e);
	expect(e).toBeInstanceOf(ReadError);
	expect(e.message).toContain("503");
	expect(e.message).toContain("claude is down");
});

test("unreachable is an error, without the request in it", async () => {
	const fn = (async () => {
		throw new TypeError("fetch failed");
	}) as unknown as typeof fetch;
	const e = await read(fn).catch((e) => e);
	expect(e).toBeInstanceOf(ReadError);
	expect(e.message).toContain("can't be reached");
	expect(e.message).not.toContain("tok");
});

test("an answer that isn't JSON is an error", async () => {
	const { fn } = fakeFetch(200, completion("Sure! Here are the results:"));
	await expect(read(fn)).rejects.toThrow("The answer wasn't JSON");
});

// Extra keys, a value as text or a confidence above 1 mean the model didn't
// keep to the schema: nothing of that answer is stored.
test("an answer off the schema is an error", async () => {
	for (const off of [
		{ ...answer, extra: "field" },
		{ ...answer, kind: "diagnosis" },
		{
			...answer,
			results: [{ ...answer.results[0], value: "0,92" }],
		},
		{
			...answer,
			results: [{ ...answer.results[0], confidence: 1.5 }],
		},
		// The marker is required: a row without it is off the schema.
		{
			...answer,
			results: [
				Object.fromEntries(
					Object.entries(answer.results[0] ?? {}).filter(
						([k]) => k !== "marker",
					),
				),
			],
		},
		{
			...answer,
			results: [{ ...answer.results[0], marker: "x".repeat(101) }],
		},
	]) {
		const { fn } = fakeFetch(200, completion(JSON.stringify(off)));
		await expect(read(fn)).rejects.toThrow(
			"The answer wasn't a reading of the document",
		);
	}
});
