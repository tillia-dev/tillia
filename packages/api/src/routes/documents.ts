import { type Context, Hono } from "hono";
import { describeRoute, validator } from "hono-openapi";
import { z } from "zod";
import { tell, translatorOf } from "../i18n";
import { DOCUMENT_KINDS, isDate } from "../lib/document-reader";
import {
	acceptDocument,
	createDocument,
	type DocumentSummary,
	deleteDocument,
	deleteResult,
	documentFile,
	getDocument,
	listDocuments,
	MAX_UPLOAD_BYTES,
	retryDocument,
	sniff,
	updateDocument,
	updateResult,
} from "../lib/documents";
import { customMarkerKey, getMarker, isCustomMarker } from "../lib/markers";

const date = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/)
	.refine(isDate, "not a date");

const id = z.object({ id: z.string() });

/** A document's own fields; null clears one, a missing key leaves it. */
export const documentInput = z
	.object({
		kind: z.enum(DOCUMENT_KINDS),
		title: z.string().trim().min(1).max(200).nullable(),
		documentDate: date.nullable(),
		notes: z.string().max(5000).nullable(),
		labName: z.string().trim().min(1).max(200).nullable(),
	})
	.partial();

/**
 * A person's correction of a result, or their decision on it. `markerKey` is
 * a catalogue marker or one of the caller's own (checked against their
 * results); `markerName` tracks it under the caller's own marker of that
 * name, made the first time. One or the other, not both.
 */
export const resultInput = z
	.object({
		markerKey: z
			.string()
			.refine(
				(k) => getMarker(k) !== undefined || isCustomMarker(k),
				"not a catalogue marker",
			)
			.nullable(),
		markerName: z
			.string()
			.trim()
			.min(1)
			.max(100)
			.refine(
				(n) => customMarkerKey(n) !== null,
				"a marker's name needs a letter or a digit",
			),
		label: z.string().trim().min(1).max(200),
		value: z.number().finite(),
		unit: z.string().trim().max(50).nullable(),
		refLow: z.number().finite().nullable(),
		refHigh: z.number().finite().nullable(),
		collectedAt: date.nullable(),
		status: z.enum(["pending", "accepted", "rejected"]),
	})
	.partial()
	.refine((p) => p.markerKey === undefined || p.markerName === undefined, {
		message: "Send markerKey or markerName, not both",
	});

const upload = z.object({
	file: z.instanceof(File, { message: "Send the document as `file`" }),
	kind: z.enum(DOCUMENT_KINDS).optional(),
	title: z.string().trim().max(200).optional(),
});

const notFound = (c: Context) => ({
	error: translatorOf(c)("errors.notFound"),
});

/** A document with why it couldn't be read, in the caller's language. */
const worded = <D extends DocumentSummary>(c: Context, d: D): D => ({
	...d,
	error: tell(translatorOf(c), d.error),
});

const app = new Hono();

/**
 * A member's records: documents they upload, read in the background, and
 * the lab results read off them for review. Every route is the caller's own:
 * another member's document, file or result is a 404.
 */
export default app
	.get(
		"/",
		describeRoute({ tags: ["Documents"], summary: "List documents" }),
		validator(
			"query",
			z.object({
				kind: z.enum(DOCUMENT_KINDS).optional(),
				q: z.string().max(200).optional(),
			}),
		),
		(c) =>
			c.json(
				listDocuments(c.var.user.id, c.req.valid("query")).map((d) =>
					worded(c, d),
				),
			),
	)
	/** Multipart: `file` (PDF, JPEG, PNG or WebP, up to 10 MB), optional `kind` and `title`. */
	.post(
		"/",
		describeRoute({ tags: ["Documents"], summary: "Upload a document" }),
		validator("form", upload, (result, c) =>
			result.success
				? undefined
				: c.json(
						{
							error: result.error
								.map((i) =>
									i.path?.length
										? `${i.path.map((p) => (typeof p === "object" ? p.key : p)).join(".")}: ${i.message}`
										: i.message,
								)
								.join("; "),
						},
						400,
					),
		),
		async (c) => {
			const { file, kind, title } = c.req.valid("form");
			if (file.size > MAX_UPLOAD_BYTES)
				return c.json({ error: translatorOf(c)("errors.tooLarge") }, 413);
			const bytes = new Uint8Array(await file.arrayBuffer());
			const mime = sniff(bytes);
			if (mime === "heic")
				return c.json({ error: translatorOf(c)("documents.heic") }, 415);
			if (!mime)
				return c.json({ error: translatorOf(c)("documents.type") }, 415);
			const created = await createDocument(c.var.user.id, {
				bytes,
				mime,
				filename: file.name,
				kind,
				title,
			});
			if ("duplicate" in created)
				return c.json(
					{
						error: translatorOf(c)("documents.duplicate"),
						id: created.duplicate,
					},
					409,
				);
			return c.json({ id: created.id }, 201);
		},
	)
	.patch(
		"/results/:resultId",
		describeRoute({ tags: ["Documents"], summary: "Correct a lab result" }),
		validator("param", z.object({ resultId: z.string() })),
		validator("json", resultInput),
		(c) => {
			const result = updateResult(
				c.var.user.id,
				c.req.valid("param").resultId,
				c.req.valid("json"),
			);
			if (result === "unknown-marker")
				return c.json(
					{ error: translatorOf(c)("documents.unknownMarker") },
					400,
				);
			return result ? c.json(result) : c.json(notFound(c), 404);
		},
	)
	.delete(
		"/results/:resultId",
		describeRoute({ tags: ["Documents"], summary: "Delete a lab result" }),
		validator("param", z.object({ resultId: z.string() })),
		// Another member's result is not found, like their document.
		(c) =>
			deleteResult(c.var.user.id, c.req.valid("param").resultId)
				? c.json({ deleted: true })
				: c.json(notFound(c), 404),
	)
	.get(
		"/:id",
		describeRoute({ tags: ["Documents"], summary: "Get a document" }),
		validator("param", id),
		(c) => {
			const d = getDocument(c.var.user.id, c.req.valid("param").id);
			return d ? c.json(worded(c, d)) : c.json(notFound(c), 404);
		},
	)
	/**
	 * The file as uploaded. Never rendered as a page of this origin: it is
	 * anyone's content, with no scripts and no sniffing, and a photo is also
	 * sandboxed. A PDF is not: Chromium's PDF viewer won't open one served
	 * with `sandbox` (it is a PDF, never HTML, so nosniff and the type hold).
	 */
	.get(
		"/:id/file",
		describeRoute({
			tags: ["Documents"],
			summary: "Download a document's file",
		}),
		validator("param", id),
		async (c) => {
			const f = documentFile(c.var.user.id, c.req.valid("param").id);
			const bytes = f
				? await Bun.file(f.path)
						.bytes()
						.catch(() => null)
				: null;
			if (!f || !bytes) return c.json(notFound(c), 404);
			return c.body(bytes, 200, {
				"Content-Type": f.mime,
				"Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(f.filename)}`,
				"X-Content-Type-Options": "nosniff",
				"Content-Security-Policy":
					f.mime === "application/pdf"
						? "default-src 'none'"
						: "sandbox; default-src 'none'",
				"Cache-Control": "private, max-age=3600",
			});
		},
	)
	.patch(
		"/:id",
		describeRoute({ tags: ["Documents"], summary: "Update a document" }),
		validator("param", id),
		validator("json", documentInput),
		(c) => {
			const d = updateDocument(
				c.var.user.id,
				c.req.valid("param").id,
				c.req.valid("json"),
			);
			return d ? c.json(worded(c, d)) : c.json(notFound(c), 404);
		},
	)
	.delete(
		"/:id",
		describeRoute({ tags: ["Documents"], summary: "Delete a document" }),
		validator("param", id),
		async (c) =>
			(await deleteDocument(c.var.user.id, c.req.valid("param").id))
				? c.json({ deleted: true })
				: c.json(notFound(c), 404),
	)
	/** Reads it again: costs a model call. */
	.post(
		"/:id/retry",
		describeRoute({ tags: ["Documents"], summary: "Read a document again" }),
		validator("param", id),
		(c) => {
			const outcome = retryDocument(c.var.user.id, c.req.valid("param").id);
			if (outcome === null) return c.json(notFound(c), 404);
			if (outcome === "busy")
				return c.json({ error: translatorOf(c)("documents.busy") }, 409);
			if (outcome === "unconfigured")
				return c.json({ error: translatorOf(c)("reader.none") }, 503);
			return c.json({ ok: true as const });
		},
	)
	/** Accepts every pending result that has a marker and a date. */
	.post(
		"/:id/accept",
		describeRoute({
			tags: ["Documents"],
			summary: "Accept a document's results",
		}),
		validator("param", id),
		(c) => {
			const d = acceptDocument(c.var.user.id, c.req.valid("param").id);
			return d ? c.json(worded(c, d)) : c.json(notFound(c), 404);
		},
	);
