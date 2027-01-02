/**
 * A member's records: uploaded documents, the model's reading of them and the
 * blood-test results read off lab reports, with the review that decides which
 * results count. Every function takes the member's id and touches only their
 * rows: another member's document is simply not found.
 *
 * Assistive, not medical: a flag only ever means "outside the lab's reference
 * range", and no value is invented. A result counts (is plotted) only once
 * accepted, automatically only when nothing about it is in doubt.
 */
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { aiBaseUrl, aiModel, aiToken, dataDir } from "../config";
import { db } from "../db";
import * as schema from "../db/schema";
import { StoredMessage } from "../i18n";
import { DEFAULT_LOCALE, type Locale } from "../i18n/locales";
import { id as newId } from "../utils/id";
import {
	type DocumentKind,
	type DocumentMime,
	gateway,
	type ReadDocument,
	ReadError,
	type Reader,
	type ReadResult,
} from "./document-reader";
import {
	CUSTOM_PREFIX,
	catalogueIn,
	customMarkerKey,
	getMarker,
	isCustomMarker,
	markerText,
	matchMarker,
	normaliseUnit,
	share,
	toCanonical,
} from "./markers";

export type DocumentStatus =
	| "uploaded"
	| "reading"
	| "needs-review"
	| "done"
	| "failed";
type ResultStatus = "pending" | "accepted" | "rejected";
type Flag = "low" | "high" | "normal";

export type LabResult = {
	id: string;
	documentId: string;
	markerKey: string | null;
	label: string;
	value: number;
	unit: string | null;
	refLow: number | null;
	refHigh: number | null;
	flag: Flag | null;
	collectedAt: string | null;
	confidence: number;
	status: ResultStatus;
	/** The reader's name for an analyte not in the catalogue, while unmapped. */
	suggestedMarker: string | null;
};

export type DocumentSummary = {
	id: string;
	kind: DocumentKind;
	title: string;
	documentDate: string | null;
	mime: DocumentMime;
	size: number;
	status: DocumentStatus;
	/** Why it couldn't be read, as stored: `tell` (../i18n) words it. */
	error: string | null;
	resultCount: number;
	pendingCount: number;
	createdAt: string;
};

export type DocumentDetail = DocumentSummary & {
	filename: string;
	notes: string | null;
	labName: string | null;
	text: string | null;
	model: string | null;
	results: LabResult[];
};

export type MarkerOverview = {
	key: string;
	name: string;
	unit: string;
	refLow: number | null;
	refHigh: number | null;
	latest: {
		value: number;
		collectedAt: string;
		flag: Flag | null;
		documentId: string;
	};
	previous: number | null;
	count: number;
	points: { collectedAt: string; value: number; flag: Flag | null }[];
};

export type MarkerSeries = {
	key: string;
	name: string;
	/** What the marker is, in a sentence; null for a member's own marker. */
	about: string | null;
	unit: string;
	points: {
		collectedAt: string;
		value: number;
		refLow: number | null;
		refHigh: number | null;
		flag: Flag | null;
		documentId: string;
		label: string;
		originalValue: number;
		originalUnit: string | null;
	}[];
	/**
	 * A member's own marker converts nothing: its readings in a unit other
	 * than the plotted one are listed here instead (always empty for a
	 * catalogue marker).
	 */
	excluded: {
		collectedAt: string;
		value: number;
		unit: string | null;
		documentId: string;
	}[];
};

/** A marker a result can be mapped to; `custom` for the member's own. */
export type CatalogueEntry = {
	key: string;
	name: string;
	unit: string;
	custom?: true;
};

export type LabsSummary = {
	documents: number;
	needsReview: number;
	markers: number;
	outsideRange: number;
};

/** At or above this, a result the reader is sure of can count without review. */
export const AUTO_ACCEPT_CONFIDENCE = 0.85;

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const docs = schema.documents;
const results = schema.labResults;
type DocumentRow = typeof docs.$inferSelect;
type ResultRow = typeof results.$inferSelect;

// --- Flags ---

/**
 * Outside the lab's printed range, when it printed one; otherwise what the
 * reader saw the report mark. Never more than that: not a diagnosis.
 */
export function flagFor(
	value: number,
	refLow: number | null,
	refHigh: number | null,
	reported: Flag | null,
): Flag | null {
	if (refLow === null && refHigh === null) return reported;
	if (refLow !== null && value < refLow) return "low";
	if (refHigh !== null && value > refHigh) return "high";
	return "normal";
}

const toResult = (r: ResultRow): LabResult => ({
	id: r.id,
	documentId: r.documentId,
	markerKey: r.markerKey,
	label: r.label,
	value: r.value,
	unit: r.unit,
	refLow: r.refLow,
	refHigh: r.refHigh,
	flag: flagFor(r.value, r.refLow, r.refHigh, r.flag),
	collectedAt: r.collectedAt,
	confidence: r.confidence,
	status: r.status,
	suggestedMarker: r.markerKey === null ? r.suggestedMarker : null,
});

// --- Documents ---

// Tables named in full: drizzle writes columns bare in a select, and a bare
// "id" in the subquery is the result's own id, which made every count 0.
const resultCount = sql<number>`(select count(*) from ${results} where ${results}.document_id = ${docs}.id)`;
const pendingCount = sql<number>`(select count(*) from ${results} where ${results}.document_id = ${docs}.id and ${results}.status = 'pending')`;

const summaryColumns = {
	id: docs.id,
	kind: docs.kind,
	title: docs.title,
	filename: docs.filename,
	documentDate: docs.documentDate,
	mime: docs.mime,
	size: docs.size,
	status: docs.status,
	error: docs.error,
	createdAt: docs.createdAt,
	resultCount,
	pendingCount,
};

type SummaryRow = Pick<
	DocumentRow,
	| "id"
	| "kind"
	| "title"
	| "filename"
	| "documentDate"
	| "mime"
	| "size"
	| "status"
	| "error"
	| "createdAt"
> & { resultCount: number; pendingCount: number };

const withoutExtension = (filename: string) =>
	filename.replace(/\.[A-Za-z0-9]{1,5}$/, "") || filename;

const toSummary = (d: SummaryRow): DocumentSummary => ({
	id: d.id,
	kind: d.kind ?? "other",
	title: d.title ?? withoutExtension(d.filename),
	documentDate: d.documentDate,
	mime: d.mime,
	size: d.size,
	status: d.status,
	error: d.error,
	resultCount: Number(d.resultCount),
	pendingCount: Number(d.pendingCount),
	createdAt: d.createdAt.toISOString(),
});

/** `%` and `_` typed by someone match themselves, not anything. */
const likePattern = (q: string) =>
	`%${q.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** A member's documents, newest (by the document's date, else the upload) first. */
export function listDocuments(
	userId: string,
	filter: { kind?: DocumentKind | undefined; q?: string | undefined } = {},
): DocumentSummary[] {
	const like = (col: AnySQLiteColumn) =>
		sql`lower(${col}) like ${likePattern(filter.q ?? "")} escape '\\'`;
	const q = filter.q?.trim();
	return db
		.select(summaryColumns)
		.from(docs)
		.where(
			and(
				eq(docs.userId, userId),
				filter.kind
					? filter.kind === "other"
						? sql`coalesce(${docs.kind}, 'other') = 'other'`
						: eq(docs.kind, filter.kind)
					: undefined,
				q
					? sql`(${like(docs.title)} or ${like(docs.filename)} or ${like(docs.labName)} or ${like(docs.ocrText)})`
					: undefined,
			),
		)
		.orderBy(
			desc(
				sql`coalesce(${docs.documentDate}, date(${docs.createdAt}, 'unixepoch'))`,
			),
			desc(docs.createdAt),
		)
		.all()
		.map(toSummary);
}

function documentRow(userId: string, id: string) {
	return db
		.select()
		.from(docs)
		.where(and(eq(docs.id, id), eq(docs.userId, userId)))
		.get();
}

/** One of the member's documents in full, or null. */
export function getDocument(userId: string, id: string): DocumentDetail | null {
	const d = documentRow(userId, id);
	if (!d) return null;
	const rows = db
		.select()
		.from(results)
		.where(and(eq(results.documentId, id), eq(results.userId, userId)))
		.orderBy(asc(results.createdAt), asc(sql`rowid`))
		.all();
	return {
		...toSummary({
			...d,
			resultCount: rows.length,
			pendingCount: rows.filter((r) => r.status === "pending").length,
		}),
		filename: d.filename,
		notes: d.notes,
		labName: d.labName,
		text: d.ocrText,
		model: d.model,
		results: rows.map(toResult),
	};
}

/** Where a member's document file is on disk, and its type, or null. */
export function documentFile(userId: string, id: string) {
	const d = documentRow(userId, id);
	return d
		? { path: join(dataDir, d.filePath), mime: d.mime, filename: d.filename }
		: null;
}

/**
 * The type of a file by its first bytes, never by its name or the browser's
 * Content-Type: a renamed .exe or an HTML page called "report.pdf" is neither.
 */
export function sniff(bytes: Uint8Array): DocumentMime | "heic" | null {
	const ascii = (from: number, to: number) =>
		String.fromCharCode(...bytes.subarray(from, to));
	if (ascii(0, 5) === "%PDF-") return "application/pdf";
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
		return "image/jpeg";
	if (
		bytes[0] === 0x89 &&
		bytes[1] === 0x50 &&
		bytes[2] === 0x4e &&
		bytes[3] === 0x47
	)
		return "image/png";
	if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
	if (
		ascii(4, 8) === "ftyp" &&
		/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(ascii(8, 12))
	)
		return "heic";
	return null;
}

const extensions: Record<DocumentMime, string> = {
	"application/pdf": "pdf",
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
};

/** The uploaded name, made safe to show: no path, no control characters. */
export function displayName(name: string) {
	const base =
		name
			.split(/[/\\]/)
			.pop()
			// biome-ignore lint/suspicious/noControlCharactersInRegex: removing them
			?.replace(/[\u0000-\u001f\u007f]/g, "")
			.trim()
			.slice(0, 200) ?? "";
	return base || "document";
}

/**
 * A user id as a directory name: as it is when it can be one (tillia's own
 * ids, most providers' `sub`), else its SHA-256 (a `sub` like `auth0|123`).
 */
function userDir(userId: string) {
	return join(
		"documents",
		/^[A-Za-z0-9_-]{1,64}$/.test(userId)
			? userId
			: new Bun.CryptoHasher("sha256").update(userId).digest("hex"),
	);
}

export type Upload = {
	bytes: Uint8Array;
	mime: DocumentMime;
	filename: string;
	kind?: DocumentKind | undefined;
	title?: string | undefined;
};

/**
 * Stores an upload (file on disk, row `uploaded`) and queues its reading.
 * The same file twice is the document already there.
 */
export async function createDocument(
	userId: string,
	upload: Upload,
): Promise<{ id: string } | { duplicate: string }> {
	const sha256 = new Bun.CryptoHasher("sha256")
		.update(upload.bytes)
		.digest("hex");
	const existing = () =>
		db
			.select({ id: docs.id })
			.from(docs)
			.where(and(eq(docs.userId, userId), eq(docs.sha256, sha256)))
			.get();
	const found = existing();
	if (found) return { duplicate: found.id };

	const id = newId();
	const filePath = join(userDir(userId), `${id}.${extensions[upload.mime]}`);
	await mkdir(join(dataDir, userDir(userId)), { recursive: true });
	await Bun.write(join(dataDir, filePath), upload.bytes);
	try {
		db.insert(docs)
			.values({
				id,
				userId,
				kind: upload.kind ?? null,
				title: upload.title?.trim() || null,
				filename: displayName(upload.filename),
				mime: upload.mime,
				size: upload.bytes.byteLength,
				sha256,
				filePath,
				status: "uploaded",
				error: reader ? null : String(new StoredMessage("reader.none")),
			})
			.run();
	} catch (e) {
		// No row, no file: an upload that failed leaves nothing behind.
		await rm(join(dataDir, filePath), { force: true });
		const raced = existing();
		if (raced) return { duplicate: raced.id };
		throw e;
	}
	enqueue(id);
	return { id };
}

/** Fields to set; null clears one, a missing or undefined key leaves it. */
export type DocumentPatch = {
	kind?: DocumentKind | undefined;
	title?: string | null | undefined;
	documentDate?: string | null | undefined;
	notes?: string | null | undefined;
	labName?: string | null | undefined;
};

export function updateDocument(
	userId: string,
	id: string,
	patch: DocumentPatch,
): DocumentDetail | null {
	if (!documentRow(userId, id)) return null;
	if (Object.values(patch).some((v) => v !== undefined))
		db.update(docs)
			.set(patch)
			.where(and(eq(docs.id, id), eq(docs.userId, userId)))
			.run();
	return getDocument(userId, id);
}

/** The document, its results and its file. */
export async function deleteDocument(userId: string, id: string) {
	const d = documentRow(userId, id);
	if (!d) return false;
	db.transaction((tx) => {
		tx.delete(results)
			.where(and(eq(results.documentId, id), eq(results.userId, userId)))
			.run();
		tx.delete(docs)
			.where(and(eq(docs.id, id), eq(docs.userId, userId)))
			.run();
	});
	await rm(join(dataDir, d.filePath), { force: true });
	return true;
}

/**
 * Reads a document again (after a failure, or to re-read one): costs a model
 * call. Null when it isn't the member's; "busy" when it is already queued or
 * being read; "unconfigured" when nothing could read it.
 */
export function retryDocument(
	userId: string,
	id: string,
): "ok" | "busy" | "unconfigured" | null {
	const d = documentRow(userId, id);
	if (!d) return null;
	if (d.status === "reading" || d.status === "uploaded") return "busy";
	if (!reader) return "unconfigured";
	db.update(docs)
		.set({ status: "uploaded", error: null })
		.where(eq(docs.id, id))
		.run();
	enqueue(id);
	return "ok";
}

/**
 * A reviewed document's status from its results: needs-review while any is
 * pending, done otherwise. Only for documents that have been read.
 */
function settle(documentId: string) {
	const d = db.select().from(docs).where(eq(docs.id, documentId)).get();
	if (!d || (d.status !== "needs-review" && d.status !== "done")) return;
	const pending = db
		.select({ n: sql<number>`count(*)` })
		.from(results)
		.where(
			and(eq(results.documentId, documentId), eq(results.status, "pending")),
		)
		.get();
	db.update(docs)
		.set({ status: Number(pending?.n ?? 0) > 0 ? "needs-review" : "done" })
		.where(eq(docs.id, documentId))
		.run();
}

/**
 * Accepts the document's pending results that can be plotted (a marker and a
 * date); the others stay pending for someone to fix. Accepting a lab report
 * with no results at all says a person has looked: it is done.
 */
export function acceptDocument(
	userId: string,
	id: string,
): DocumentDetail | null {
	if (!documentRow(userId, id)) return null;
	db.update(results)
		.set({ status: "accepted", reviewedAt: new Date() })
		.where(
			and(
				eq(results.documentId, id),
				eq(results.userId, userId),
				eq(results.status, "pending"),
				sql`${results.markerKey} is not null`,
				sql`${results.collectedAt} is not null`,
			),
		)
		.run();
	settle(id);
	return getDocument(userId, id);
}

// --- Results ---

/** Fields to set; null clears one, a missing or undefined key leaves it. */
export type ResultPatch = {
	markerKey?: string | null | undefined;
	label?: string | undefined;
	value?: number | undefined;
	unit?: string | null | undefined;
	refLow?: number | null | undefined;
	refHigh?: number | null | undefined;
	collectedAt?: string | null | undefined;
	status?: ResultStatus | undefined;
	/** Tracks it under the member's own marker of that name (instead of `markerKey`). */
	markerName?: string | undefined;
};

/**
 * The member's own marker with this key, or null. One exists once a person
 * has mapped a result to it (by name, or by its key); its name is the one
 * given then, kept from the first result mapped to it.
 */
function customMarker(userId: string, key: string) {
	if (!isCustomMarker(key)) return null;
	const row = db
		.select({ name: results.markerName })
		.from(results)
		.where(and(eq(results.userId, userId), eq(results.markerKey, key)))
		.orderBy(asc(results.createdAt), asc(sql`rowid`))
		.get();
	return row ? { key, name: row.name ?? key } : null;
}

/**
 * A person's correction or decision: from then on, a re-read keeps it.
 * "unknown-marker" for a marker that isn't the catalogue's or the member's
 * own (another member's is as unknown as a made-up one).
 */
export function updateResult(
	userId: string,
	resultId: string,
	patch: ResultPatch,
): LabResult | null | "unknown-marker" {
	const where = and(eq(results.id, resultId), eq(results.userId, userId));
	const r = db.select().from(results).where(where).get();
	if (!r) return null;
	const { markerName, ...fields } = patch;
	let mapping: { markerKey?: string | null; markerName?: string | null } = {};
	if (markerName !== undefined) {
		const key = customMarkerKey(markerName);
		if (!key) return "unknown-marker";
		mapping = {
			markerKey: key,
			// A name already tracked keeps the name it was first given.
			markerName: customMarker(userId, key)?.name ?? markerName.trim(),
		};
	} else if (fields.markerKey !== undefined) {
		const key = fields.markerKey;
		if (key !== null && isCustomMarker(key)) {
			const own = customMarker(userId, key);
			if (!own) return "unknown-marker";
			mapping = { markerName: own.name };
		} else mapping = { markerName: null };
	}
	const [updated] = db
		.update(results)
		.set({ ...fields, ...mapping, reviewedAt: new Date() })
		.where(where)
		.returning()
		.all();
	settle(r.documentId);
	return updated ? toResult(updated) : null;
}

export function deleteResult(userId: string, resultId: string) {
	const [deleted] = db
		.delete(results)
		.where(and(eq(results.id, resultId), eq(results.userId, userId)))
		.returning({ documentId: results.documentId })
		.all();
	if (deleted) settle(deleted.documentId);
	return Boolean(deleted);
}

// --- Markers over time ---

/**
 * A member's accepted, dated results, oldest first. A report that reprints
 * earlier results as history ("Antériorités") repeats a point another report
 * already holds: the same marker, date, value and unit count once, from the
 * earliest report. A value one report prints in two units is two points;
 * the one in the marker's own unit comes last, so it is the day's "latest"
 * and shows the lab's own number, not a conversion of the other.
 */
function acceptedRows(userId: string, markerKey?: string) {
	const rows = db
		.select({ result: results })
		.from(results)
		.innerJoin(docs, eq(docs.id, results.documentId))
		.where(
			and(
				eq(results.userId, userId),
				eq(results.status, "accepted"),
				markerKey
					? eq(results.markerKey, markerKey)
					: sql`${results.markerKey} is not null`,
				sql`${results.collectedAt} is not null`,
			),
		)
		.orderBy(
			asc(results.collectedAt),
			asc(docs.documentDate),
			// Same day, same report date: the report uploaded first. Ids are
			// random and createdAt is in seconds, so rowid settles ties.
			asc(docs.createdAt),
			asc(sql`"documents".rowid`),
			asc(results.createdAt),
			asc(sql`"lab_results".rowid`),
		)
		.all()
		.map(({ result }) => result);
	// Rows of one report on one day are adjacent: order each such run by unit.
	const own = (r: ResultRow) => {
		const unit = r.markerKey ? getMarker(r.markerKey)?.unit : undefined;
		return unit !== undefined &&
			normaliseUnit(r.unit ?? "") === normaliseUnit(unit)
			? 1
			: 0;
	};
	const ordered = rows
		.map((r, i) => ({ r, i, own: own(r), start: 0 }))
		.map((x, i, all) => {
			const prev = all[i - 1];
			x.start =
				prev &&
				prev.r.collectedAt === x.r.collectedAt &&
				prev.r.documentId === x.r.documentId
					? prev.start
					: i;
			return x;
		})
		.sort((a, b) => a.start - b.start || a.own - b.own || a.i - b.i)
		.map(({ r }) => r);
	const seen = new Set<string>();
	return ordered.flatMap((r) => {
		const key = [
			r.markerKey,
			r.collectedAt,
			r.value,
			normaliseUnit(r.unit ?? ""),
		].join("|");
		if (seen.has(key)) return [];
		seen.add(key);
		return [r];
	});
}

type Point = MarkerSeries["points"][number];
type Series = Omit<MarkerSeries, "key" | "about">;

/** A catalogue marker's point in its canonical unit, or null when the unit doesn't convert. */
function cataloguePoint(r: ResultRow): Point | null {
	const key = r.markerKey as string;
	const value = toCanonical(key, r.value, r.unit);
	if (!value) return null;
	const bound = (b: number | null) =>
		b === null ? null : (toCanonical(key, b, r.unit)?.value ?? null);
	const refLow = bound(r.refLow);
	const refHigh = bound(r.refHigh);
	return {
		collectedAt: r.collectedAt as string,
		value: value.value,
		refLow,
		refHigh,
		flag: flagFor(value.value, refLow, refHigh, r.flag),
		documentId: r.documentId,
		label: r.label,
		originalValue: r.value,
		originalUnit: r.unit,
	};
}

/**
 * A member's own marker over time. Nothing converts, so one unit is plotted:
 * the one most of its readings are in (a tie: the latest reading's); the
 * others are listed as excluded, never mixed in. A reading with no unit is
 * in a unit of its own, shown "—".
 */
function customSeries(rows: ResultRow[]): Series {
	const unitOf = (r: ResultRow) => normaliseUnit(r.unit ?? "");
	const groups = new Map<string, { count: number; last: number }>();
	rows.forEach((r, i) => {
		const g = groups.get(unitOf(r));
		groups.set(unitOf(r), { count: (g?.count ?? 0) + 1, last: i });
	});
	let unit: string | null = null;
	let best = { count: 0, last: -1 };
	for (const [u, g] of groups)
		if (
			g.count > best.count ||
			(g.count === best.count && g.last > best.last)
		) {
			unit = u;
			best = g;
		}
	const included = rows.filter((r) => unitOf(r) === unit);
	return {
		name: rows.at(-1)?.markerName ?? rows.at(-1)?.markerKey ?? "",
		unit: included.at(-1)?.unit?.trim() || "—",
		points: included.map((r) => ({
			collectedAt: r.collectedAt as string,
			value: r.value,
			refLow: r.refLow,
			refHigh: r.refHigh,
			flag: flagFor(r.value, r.refLow, r.refHigh, r.flag),
			documentId: r.documentId,
			label: r.label,
			originalValue: r.value,
			originalUnit: r.unit,
		})),
		excluded: rows
			.filter((r) => unitOf(r) !== unit)
			.map((r) => ({
				collectedAt: r.collectedAt as string,
				value: r.value,
				unit: r.unit,
				documentId: r.documentId,
			})),
	};
}

/** Every marker the member has accepted, dated results for, by key. */
function seriesByKey(userId: string, locale: Locale, markerKey?: string) {
	const rowsByKey = new Map<string, ResultRow[]>();
	for (const r of acceptedRows(userId, markerKey)) {
		const key = r.markerKey as string;
		rowsByKey.set(key, [...(rowsByKey.get(key) ?? []), r]);
	}
	const series = new Map<string, Series>();
	for (const [key, rows] of rowsByKey) {
		if (isCustomMarker(key)) {
			series.set(key, customSeries(rows));
			continue;
		}
		const marker = getMarker(key);
		if (!marker) continue;
		series.set(key, {
			name: markerText(marker, locale).name,
			unit: marker.unit,
			points: rows.flatMap((r) => cataloguePoint(r) ?? []),
			excluded: [],
		});
	}
	return series;
}

const outside = (flag: Flag | null) => flag === "low" || flag === "high";

/** One entry per marker the member has accepted results for: outside the range first, then by name. */
export function listMarkers(
	userId: string,
	locale: Locale = DEFAULT_LOCALE,
): MarkerOverview[] {
	const overview: MarkerOverview[] = [];
	for (const [key, { name, unit, points }] of seriesByKey(userId, locale)) {
		const latest = points.at(-1);
		if (!latest) continue;
		overview.push({
			key,
			name,
			unit,
			refLow: latest.refLow,
			refHigh: latest.refHigh,
			latest: {
				value: latest.value,
				collectedAt: latest.collectedAt,
				flag: latest.flag,
				documentId: latest.documentId,
			},
			// The last test before, not the same day's value in its other unit.
			previous:
				points.findLast(
					(p) => p.collectedAt.slice(0, 10) < latest.collectedAt.slice(0, 10),
				)?.value ?? null,
			count: points.length,
			points: points.map(({ collectedAt, value, flag }) => ({
				collectedAt,
				value,
				flag,
			})),
		});
	}
	return overview.sort(
		(a, b) =>
			Number(outside(b.latest.flag)) - Number(outside(a.latest.flag)) ||
			a.name.localeCompare(b.name, locale),
	);
}

/**
 * One marker's accepted points, oldest first; null for a key that is neither
 * the catalogue's nor one of the member's own markers.
 */
export function markerSeries(
	userId: string,
	key: string,
	locale: Locale,
): MarkerSeries | null {
	const known = getMarker(key);
	const text = known && markerText(known, locale);
	const about = text?.about ?? null;
	const found = seriesByKey(userId, locale, key).get(key);
	if (found) return { key, about, ...found };
	const marker = text ?? customMarker(userId, key);
	return marker
		? {
				key,
				name: marker.name,
				about,
				unit: known?.unit ?? "—",
				points: [],
				excluded: [],
			}
		: null;
}

/**
 * The markers a member can map a result to: the catalogue, then their own
 * (by name), each own one in the unit its plot uses.
 */
export function catalogue(userId: string, locale: Locale): CatalogueEntry[] {
	const own = db
		.select({ key: results.markerKey, name: results.markerName })
		.from(results)
		.where(
			and(
				eq(results.userId, userId),
				sql`${results.markerKey} like ${`${CUSTOM_PREFIX}%`}`,
			),
		)
		.orderBy(asc(results.createdAt), asc(sql`rowid`))
		.all();
	const names = new Map<string, string>();
	for (const r of own)
		if (r.key && !names.has(r.key)) names.set(r.key, r.name ?? r.key);
	const plotted = seriesByKey(userId, locale);
	const custom = [...names]
		.map(([key, name]) => ({
			key,
			name,
			unit: plotted.get(key)?.unit ?? "—",
			custom: true as const,
		}))
		.sort((a, b) => a.name.localeCompare(b.name, locale));
	return [...catalogueIn(locale), ...custom];
}

export function labsSummary(userId: string): LabsSummary {
	const counts = db
		.select({
			documents: sql<number>`count(*)`,
			needsReview: sql<number>`sum(case when ${docs.status} = 'needs-review' then 1 else 0 end)`,
		})
		.from(docs)
		.where(eq(docs.userId, userId))
		.get();
	const overview = listMarkers(userId);
	return {
		documents: Number(counts?.documents ?? 0),
		needsReview: Number(counts?.needsReview ?? 0),
		markers: overview.length,
		outsideRange: overview.filter((m) => outside(m.latest.flag)).length,
	};
}

// --- Reading ---

/**
 * Whether a freshly read result can count without a person: a known marker,
 * a reading the model is sure of, a unit that converts and a date to plot it
 * at (a member's own marker converts nothing: any printed unit will do).
 * Anything else waits in review.
 */
function autoAccepts(r: {
	markerKey: string | null;
	value: number;
	unit: string | null;
	confidence: number;
	collectedAt: string | null;
}) {
	return (
		r.markerKey !== null &&
		r.confidence >= AUTO_ACCEPT_CONFIDENCE &&
		toCanonical(r.markerKey, r.value, r.unit) !== null &&
		r.collectedAt !== null
	);
}

/**
 * Which marker a freshly read result is, by the first of these that holds:
 * its label is a catalogue alias (authoritative); the model named a
 * catalogue key; the model named an analyte the member already tracks as
 * their own marker (a person confirmed that name before). Otherwise it is
 * unmapped, and a name the model proposed is only a suggestion for a person
 * to confirm: the reader never starts a trend line by itself. Whether it
 * then counts without review is autoAccepts' call, whose unit check is the
 * cross-check on the model's key.
 */
function markerFor(userId: string, r: ReadResult) {
	const suggestedMarker = r.marker && !getMarker(r.marker) ? r.marker : null;
	const alias = matchMarker(r.label, r.unit);
	if (alias) return { markerKey: alias, markerName: null, suggestedMarker };
	const named =
		r.marker && getMarker(r.marker) ? share(r.marker, r.unit) : null;
	if (named) return { markerKey: named, markerName: null, suggestedMarker };
	const key = suggestedMarker ? customMarkerKey(suggestedMarker) : null;
	const own = key ? customMarker(userId, key) : null;
	return own
		? { markerKey: own.key, markerName: own.name, suggestedMarker }
		: { markerKey: null, markerName: null, suggestedMarker };
}

/**
 * Stores a reading. What a person entered (kind, title, date, lab) stays;
 * the reading fills only what is empty. A re-read replaces the results no
 * person has touched (pending ones and those accepted automatically) and
 * keeps every reviewed one, skipping new rows with a reviewed row's label.
 */
export function saveReading(id: string, read: ReadDocument, model: string) {
	db.transaction((tx) => {
		const d = tx.select().from(docs).where(eq(docs.id, id)).get();
		if (!d) return;
		const kind = d.kind ?? read.kind;
		const documentDate = d.documentDate ?? read.documentDate;
		tx.delete(results)
			.where(and(eq(results.documentId, id), isNull(results.reviewedAt)))
			.run();
		const reviewed = new Set(
			tx
				.select({ label: results.label })
				.from(results)
				.where(eq(results.documentId, id))
				.all()
				.map((r) => r.label.trim().toLowerCase()),
		);
		const rows = read.results
			.filter((r) => !reviewed.has(r.label.trim().toLowerCase()))
			.map((r) => {
				const row = {
					documentId: id,
					userId: d.userId,
					...markerFor(d.userId, r),
					label: r.label,
					value: r.value,
					unit: r.unit,
					refLow: r.refLow,
					refHigh: r.refHigh,
					flag: r.flag,
					collectedAt: r.collectedAt ?? documentDate,
					confidence: r.confidence,
				};
				return {
					...row,
					status: autoAccepts(row)
						? ("accepted" as const)
						: ("pending" as const),
				};
			});
		if (rows.length > 0) tx.insert(results).values(rows).run();
		const all = tx
			.select({ status: results.status })
			.from(results)
			.where(eq(results.documentId, id))
			.all();
		const needsReview =
			all.some((r) => r.status === "pending") ||
			(kind === "lab" && all.length === 0);
		tx.update(docs)
			.set({
				kind,
				title: d.title ?? read.title,
				documentDate,
				labName: d.labName ?? read.labName,
				ocrText: read.text,
				model,
				readAt: new Date(),
				status: needsReview ? "needs-review" : "done",
				error: null,
			})
			.where(eq(docs.id, id))
			.run();
	});
}

function fail(id: string, message: string) {
	db.update(docs)
		.set({ status: "failed", error: message })
		.where(eq(docs.id, id))
		.run();
}

/**
 * Re-matches the results still waiting for a person against the catalogue as
 * it is now: a marker added since (or a better match) takes a pending result
 * out of review when it passes the same rule a fresh reading does. Run at
 * start, so a deploy that teaches the catalogue something applies to what was
 * already read. Results a person touched are never changed, and only the
 * catalogue is matched: no member's own marker is ever made here.
 */
export function rematchResults() {
	db.transaction((tx) => {
		const touched = new Set<string>();
		const pending = tx
			.select()
			.from(results)
			.where(and(eq(results.status, "pending"), isNull(results.reviewedAt)))
			.all();
		for (const r of pending) {
			const markerKey = matchMarker(r.label, r.unit);
			if (!markerKey || markerKey === r.markerKey) continue;
			const accepted = autoAccepts({ ...r, markerKey });
			tx.update(results)
				.set({
					markerKey,
					markerName: null,
					...(accepted ? { status: "accepted" as const } : {}),
				})
				.where(eq(results.id, r.id))
				.run();
			touched.add(r.documentId);
		}
		for (const documentId of touched) settle(documentId);
	});
}

/** The configured reader, or null when no reading service is set. */
export function createReader(): Reader | null {
	return aiBaseUrl ? gateway(aiBaseUrl, aiToken, aiModel) : null;
}

let reader = createReader();
let readerModel = aiModel;

/** Swaps the reader (tests: a stub, no network; null: none configured). */
export function setReader(next: Reader | null, model = aiModel) {
	reader = next;
	readerModel = model;
}

/** Whether uploads get read at all (AI_BASE_URL set); unset, they wait. */
export function readerConfigured() {
	return reader !== null;
}

/**
 * Documents are read one at a time, in the server, after the upload has been
 * answered (shopping's receipts work the same): nobody waits on a model, and
 * a burst of uploads doesn't hit the reading service at once. A reading that
 * fails leaves the document failed, file kept, until someone retries it.
 */
const queue: string[] = [];
let draining: Promise<void> | null = null;

function enqueue(id: string) {
	if (!reader || queue.includes(id)) return;
	queue.push(id);
	draining ??= drain().finally(() => {
		draining = null;
	});
}

async function drain() {
	for (let id = queue.shift(); id; id = queue.shift()) {
		const d = db.select().from(docs).where(eq(docs.id, id)).get();
		const read = reader;
		if (!d || !read) continue;
		db.update(docs)
			.set({ status: "reading", error: null })
			.where(eq(docs.id, id))
			.run();
		try {
			const bytes = await Bun.file(join(dataDir, d.filePath)).bytes();
			saveReading(
				id,
				await read({ mime: d.mime, bytes, filename: d.filename }),
				readerModel,
			);
		} catch (e) {
			// The reason only: never the request, which carries the token.
			console.error(`document ${id}: ${(e as Error).message}`);
			fail(id, e instanceof ReadError ? String(e.said) : (e as Error).message);
		}
	}
}

/** Resolves once the queue is empty (tests wait on readings with it). */
export const idle = () => draining ?? Promise.resolve();

/**
 * Documents a restart interrupted, or uploaded while nothing could read
 * them: read them now, if something can.
 */
export function resumeReading() {
	if (!reader) return;
	const ids = db
		.select({ id: docs.id })
		.from(docs)
		.where(inArray(docs.status, ["uploaded", "reading"]))
		.orderBy(asc(docs.createdAt))
		.all();
	for (const { id } of ids) enqueue(id);
}
