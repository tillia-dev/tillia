import { createHash, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "../db";
import * as schema from "../db/schema";

/**
 * The personal key (`tillia_sk_…`) is stored as its SHA-256 only
 * (users.api_key): a copy of the database can't be replayed as anyone's key.
 * The key is random (32 bytes), so a plain hash needs no salt or stretching.
 */
export const hashApiKey = (key: string) =>
	createHash("sha256").update(key).digest("hex");

/** The member a personal key belongs to, or undefined. */
export async function userForApiKey(key: string) {
	const hash = hashApiKey(key);
	const [user] = await db
		.select({ id: schema.users.id, apiKeyHash: schema.users.apiKeyHash })
		.from(schema.users)
		.where(eq(schema.users.apiKeyHash, hash))
		.limit(1);
	// The lookup's timing can only depend on the hash, which a caller can't
	// steer; the final comparison is constant-time all the same.
	if (
		!user ||
		!timingSafeEqual(Buffer.from(user.apiKeyHash), Buffer.from(hash))
	)
		return undefined;
	return { id: user.id };
}
