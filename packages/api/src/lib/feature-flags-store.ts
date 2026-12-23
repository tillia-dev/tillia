/** A member's feature flags, from the database; the list is in ./feature-flags. */
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db";
import * as schema from "../db/schema";
import { type FeatureFlag, featureFlagKeys } from "./feature-flags";

/** The flags one member has on. */
export async function enabledFlags(userId: string): Promise<FeatureFlag[]> {
	const t = schema.featureFlags;
	const rows = await db
		.select({ flag: t.flag })
		.from(t)
		.where(
			and(
				eq(t.userId, userId),
				eq(t.enabled, true),
				inArray(t.flag, [...featureFlagKeys]),
			),
		);
	return rows.map((r) => r.flag);
}

export async function setFlag(
	userId: string,
	flag: FeatureFlag,
	enabled: boolean,
) {
	const t = schema.featureFlags;
	const set = { enabled, updatedAt: new Date() };
	await db
		.insert(t)
		.values({ userId, flag, ...set })
		.onConflictDoUpdate({ target: [t.userId, t.flag], set });
}
