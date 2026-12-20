import { Database } from "bun:sqlite";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { dbFile } from "../config";
import * as schema from "./schema";

const sqlite = new Database(dbFile);

sqlite.run("PRAGMA journal_mode = WAL;");

export const db = drizzle({
	client: sqlite,
	relations: schema.relations,
	schema,
});

// On open rather than as a separate step before start: the image runs only
// `bun src/index.ts`, and nothing may touch the database before it is current.
migrate(db, { migrationsFolder: join(import.meta.dir, "../../drizzle") });
