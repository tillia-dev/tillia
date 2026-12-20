/**
 * Writes the API reference's OpenAPI document from the routes:
 * `bun run openapi` (from packages/api). The app needs a valid environment
 * to load, so this sets a throwaway one on a temporary database.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = await mkdtemp(join(tmpdir(), "tillia-openapi-"));
Object.assign(Bun.env, {
	DB_FILE_NAME: join(dir, "sqlite.db"),
	ORIGIN: "https://tillia.example.com",
	TILLIA_ADMIN_EMAIL: "owner@example.com",
	TILLIA_ADMIN_PASSWORD: "openapi-generation-only",
	ENCRYPTION_KEY:
		"3f9a1c0e7b2d4f6a8c1e3b5d7f9a2c4e6b8d0f1a3c5e7b9d2f4a6c8e0b1d3f5a",
	TILLIA_GARMIN: "off",
});
try {
	const { openApiDocument } = await import("../src/openapi.ts");
	const out = join(
		import.meta.dir,
		"../../../sites/docs/api-reference/openapi.json",
	);
	await Bun.write(
		out,
		`${JSON.stringify(await openApiDocument(), null, "\t")}\n`,
	);
	console.log(`Wrote ${out}`);
} finally {
	await rm(dir, { recursive: true, force: true });
}
