/**
 * RFC 4180 CSV: quoted fields may hold commas, doubled quotes and line
 * breaks (WHOOP's journal notes do); CRLF or LF; a leading BOM (a file
 * re-saved by Excel has one) is dropped. Rows of nothing are skipped.
 */
export function parseCsv(text: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = "";
	let quoted = false;
	let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;

	const endRow = () => {
		row.push(field);
		field = "";
		if (row.length > 1 || row[0] !== "") rows.push(row);
		row = [];
	};

	for (; i < text.length; i++) {
		const ch = text[i];
		if (quoted) {
			if (ch === '"') {
				if (text[i + 1] === '"') {
					field += '"';
					i++;
				} else quoted = false;
			} else field += ch;
		} else if (ch === '"') quoted = true;
		else if (ch === ",") {
			row.push(field);
			field = "";
		} else if (ch === "\n") endRow();
		else if (ch === "\r") {
			if (text[i + 1] === "\n") i++;
			endRow();
		} else field += ch;
	}
	if (field !== "" || row.length > 0) endRow();
	return rows;
}

/** Rows as records keyed by the header row's (trimmed) names. */
export function csvRecords(text: string) {
	const [header, ...rows] = parseCsv(text);
	const columns = (header ?? []).map((h) => h.trim());
	return {
		columns,
		records: rows.map((r) =>
			Object.fromEntries(columns.map((c, i) => [c, (r[i] ?? "").trim()])),
		),
	};
}
