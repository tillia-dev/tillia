/**
 * A member's saved Garmin session: the service keeps one per account under
 * `<dataDir>/garmin/accounts`, named by the integration's id. It outlives the
 * database row unless someone takes it away.
 */
import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { dataDir } from "../../config";
import { db } from "../../db";
import * as schema from "../../db/schema";
import { garminAvailable } from "./service";

const accountsDir = join(dataDir, "garmin", "accounts");

const reason = (error: unknown) =>
	error instanceof Error ? error.message : "unknown error";

/** The token folder, the one set aside during a login, and the email marker. */
async function removeFiles(id: string) {
	for (const name of [id, `${id}.old`, `${id}.email`])
		await rm(join(accountsDir, name), { recursive: true, force: true }).catch(
			(error: unknown) =>
				console.error(
					`garmin: couldn't delete the files of account ${id}: ${reason(error)}`,
				),
		);
}

/**
 * Asks the service to drop the account's session, then deletes its files
 * here too, since the service may be down. Never throws: a removal mustn't
 * depend on it.
 */
export async function forgetGarminAccount(id: string) {
	if (garminAvailable()) {
		try {
			const res = await fetch(`${Bun.env.GARMIN_API_URL}/account`, {
				method: "DELETE",
				headers: {
					"X-API-Key": Bun.env.GARMIN_ADMIN_KEY ?? "",
					"X-Garmin-Account": id,
				},
				signal: AbortSignal.timeout(5000),
			});
			if (!res.ok) throw new Error(`HTTP error: ${res.status}`);
		} catch (error) {
			console.error(
				`garmin: the service couldn't forget account ${id}: ${reason(error)}`,
			);
		}
	}
	await removeFiles(id);
}

/** At boot: sessions of removed integrations, which older versions left behind. */
export async function forgetOrphanedAccounts() {
	// No folder yet: nothing was ever saved.
	const entries = await readdir(accountsDir).catch(() => []);
	const connected = new Set(
		(
			await db
				.select({ id: schema.integrations.id })
				.from(schema.integrations)
				.where(eq(schema.integrations.vendor, "garmin"))
		).map((row) => row.id),
	);
	for (const id of new Set(entries.map((e) => e.replace(/\.(email|old)$/, ""))))
		if (!connected.has(id)) await removeFiles(id);
}
