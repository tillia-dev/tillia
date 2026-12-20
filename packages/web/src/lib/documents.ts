import { format, parseISO } from "date-fns";

/** What the server reads: PDFs and the three image types browsers show. */
export const ACCEPTED_TYPES = [
	"application/pdf",
	"image/jpeg",
	"image/png",
	"image/webp",
] as const;

/** The server's upload limit. */
export const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Why a file won't be accepted, before it is sent, or null when it will. The
 * server checks the same; this saves the wait and says what to do instead.
 * iPhones save photos as HEIC, which the server can't show or read.
 */
export function uploadProblem(file: {
	name: string;
	type: string;
	size: number;
}) {
	const heic =
		/^image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name);
	if (heic) return "HEIC photos aren't supported: export it as JPEG first.";
	if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type))
		return "Only PDF, JPEG, PNG or WebP files can be added.";
	if (file.size > MAX_BYTES) return "Over 10 MB: too large to add.";
	return null;
}

export const KIND_LABELS = {
	lab: "Lab report",
	prescription: "Prescription",
	letter: "Letter",
	vaccination: "Vaccination",
	imaging: "Imaging",
	other: "Other",
} as const;

export type Kind = keyof typeof KIND_LABELS;
export const KINDS = Object.keys(KIND_LABELS) as Kind[];

/** "2026-03-14" (or an ISO timestamp) as "14 Mar 2026". */
export const dateLabel = (date: string) => format(parseISO(date), "d MMM yyyy");

/**
 * Filters on the document list, as chips: "Document type · is · Prescription".
 * Applied in the browser to what the search returned (a person's documents
 * are a short list), so every filter can also be negated.
 */
export const STATUS_LABELS = {
	"needs-review": "Needs review",
	reading: "Reading",
	failed: "Failed",
	done: "Done",
} as const;
export type StatusFilter = keyof typeof STATUS_LABELS;

export const FILTER_FIELDS = {
	kind: {
		label: "Document type",
		options: KINDS.map((value) => ({ value, label: KIND_LABELS[value] })),
	},
	status: {
		label: "Status",
		options: (Object.keys(STATUS_LABELS) as StatusFilter[]).map((value) => ({
			value,
			label: STATUS_LABELS[value],
		})),
	},
} as const;
export type FilterField = keyof typeof FILTER_FIELDS;

/** `value: null` is a chip still waiting for its value: it filters nothing. */
export type DocumentFilter = {
	field: FilterField;
	negated: boolean;
	value: string | null;
};

/** What the filters compare: waiting to be read counts as reading. */
const statusOf = (status: string): StatusFilter =>
	status === "uploaded" ? "reading" : (status as StatusFilter);

/** Whether a document passes every finished filter (all of them must hold). */
export function matchesFilters(
	doc: { kind: string; status: string },
	filters: DocumentFilter[],
) {
	return filters.every((f) => {
		if (f.value === null) return true;
		const actual = f.field === "kind" ? doc.kind : statusOf(doc.status);
		return (actual === f.value) !== f.negated;
	});
}
