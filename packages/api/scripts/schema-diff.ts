/**
 * Compares the schema of two SQLite databases: tables, columns, indexes,
 * foreign keys, views and triggers. Exits 0 when they match, 1 when not.
 *
 *   bun scripts/schema-diff.ts <a> <b>
 *
 * Each of `a` and `b` is a database file (opened read-only) or a migrations
 * folder (like drizzle/), applied to an empty in-memory database first. So
 * `bun scripts/schema-diff.ts /path/to/upgraded.db drizzle` checks a database
 * against what a fresh install gets.
 *
 * Ignored, as not part of the schema: drizzle's `__drizzle_migrations`,
 * SQLite's own `sqlite_*` tables, column order (queries name their columns)
 * and the generated names of UNIQUE/PRIMARY KEY indexes (compared by
 * columns instead).
 */
import { Database } from "bun:sqlite";
import { statSync } from "node:fs";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";

type Row = Record<string, unknown>;

function open(path: string): Database {
	if (statSync(path).isDirectory()) {
		const sqlite = new Database(":memory:");
		migrate(drizzle({ client: sqlite }), { migrationsFolder: path });
		return sqlite;
	}
	return new Database(path, { readonly: true });
}

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** One line per schema fact, sorted: equal sets mean equal schemas. */
function describe(sqlite: Database): string[] {
	const facts: string[] = [];
	const tables = sqlite
		.query(
			"SELECT name, type, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name != '__drizzle_migrations' AND type IN ('table', 'view', 'trigger')",
		)
		.all() as { name: string; type: string; sql: string }[];

	for (const { name, type, sql } of tables) {
		if (type !== "table") {
			facts.push(`${type} ${name}: ${sql.replace(/\s+/g, " ").trim()}`);
			continue;
		}
		const t = quote(name);
		const [info] = sqlite.query(`PRAGMA table_list(${t})`).all() as {
			wr: number;
			strict: number;
		}[];
		facts.push(
			`table ${name}${info?.wr ? " WITHOUT ROWID" : ""}${info?.strict ? " STRICT" : ""}`,
		);
		for (const c of sqlite.query(`PRAGMA table_info(${t})`).all() as Row[])
			facts.push(
				`column ${name}.${c.name} ${c.type || "(none)"}${c.notnull ? " NOT NULL" : ""}${c.pk ? ` PK#${c.pk}` : ""}${c.dflt_value !== null ? ` DEFAULT ${c.dflt_value}` : ""}`,
			);
		for (const i of sqlite.query(`PRAGMA index_list(${t})`).all() as Row[]) {
			const cols = (
				sqlite
					.query(`PRAGMA index_info(${quote(String(i.name))})`)
					.all() as Row[]
			)
				.map((c) => c.name)
				.join(", ");
			// "c": CREATE INDEX, named by us; "u"/"pk": a constraint's, named by SQLite.
			const label = i.origin === "c" ? String(i.name) : `(${i.origin})`;
			facts.push(
				`index ${name} ${label}${i.unique ? " UNIQUE" : ""}${i.partial ? " PARTIAL" : ""} (${cols})`,
			);
		}
		const fks = new Map<number, Row[]>();
		for (const f of sqlite
			.query(`PRAGMA foreign_key_list(${t})`)
			.all() as Row[]) {
			const id = Number(f.id);
			fks.set(id, [...(fks.get(id) ?? []), f]);
		}
		for (const parts of fks.values()) {
			const [f] = parts;
			if (!f) continue;
			facts.push(
				`foreign key ${name} (${parts.map((p) => p.from).join(", ")}) → ${f.table} (${parts.map((p) => p.to).join(", ")}) ON UPDATE ${f.on_update} ON DELETE ${f.on_delete}`,
			);
		}
	}
	return facts.sort();
}

const [a, b] = process.argv.slice(2);
if (!a || !b) {
	console.error(
		"usage: bun scripts/schema-diff.ts <db-or-migrations-a> <db-or-migrations-b>",
	);
	process.exit(2);
}

const left = describe(open(a));
const right = describe(open(b));
const onlyLeft = left.filter((f) => !right.includes(f));
const onlyRight = right.filter((f) => !left.includes(f));

if (onlyLeft.length === 0 && onlyRight.length === 0) {
	console.log(`identical: ${left.length} schema facts`);
	process.exit(0);
}
for (const f of onlyLeft) console.log(`- ${f}`);
for (const f of onlyRight) console.log(`+ ${f}`);
console.log(
	`differ: ${onlyLeft.length} only in ${a}, ${onlyRight.length} only in ${b}`,
);
process.exit(1);
