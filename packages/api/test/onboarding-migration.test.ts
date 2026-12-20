/**
 * The onboarding migration on a database from before it: members who
 * already have data are marked onboarded, so an upgrade never sends someone
 * established through first-run setup; a member with nothing yet still goes.
 */
import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";

const drizzleDir = join(import.meta.dir, "../drizzle");

test("marks members with data onboarded and leaves new ones to onboard", async () => {
	const dir = await mkdtemp(join(tmpdir(), "tillia-onboarding-migration-"));
	try {
		// The migrations as they were before onboarding.
		const before = join(dir, "before");
		for (const name of ["20261219112106_baseline", "20261219131427_whoop"])
			await cp(join(drizzleDir, name), join(before, name), { recursive: true });

		const sqlite = new Database(join(dir, "db.sqlite"));
		const db = drizzle({ client: sqlite });
		migrate(db, { migrationsFolder: before });
		const user = (id: string) =>
			sqlite.run(
				"INSERT INTO users (id, name, email, password, api_key) VALUES (?, ?, ?, '', ?)",
				[id, id, `${id}@example.com`, `key-${id}`],
			);
		for (const id of ["synced", "documents", "fresh"]) user(id);
		sqlite.run(
			"INSERT INTO integrations (id, vendor, user_id) VALUES ('i1', 'garmin', 'synced')",
		);
		sqlite.run(
			"INSERT INTO documents (id, user_id, filename, mime, size, sha256, file_path, status, created_at) VALUES ('d1', 'documents', 'a.pdf', 'application/pdf', 1, 'x', 'documents/d1.pdf', 'ready', 0)",
		);

		migrate(db, { migrationsFolder: drizzleDir });

		const onboarded = Object.fromEntries(
			sqlite
				.query<{ id: string; onboarded_at: number | null }, []>(
					"SELECT id, onboarded_at FROM users",
				)
				.all()
				.map((r) => [r.id, r.onboarded_at !== null]),
		);
		expect(onboarded).toEqual({ synced: true, documents: true, fresh: false });
		sqlite.close();
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});
