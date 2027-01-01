import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { ntfyUrl, origin } from "../config";
import { db } from "../db";
import * as schema from "../db/schema";
import { StoredMessage, type Translator, translator } from "../i18n";
import { decrypt } from "../utils/crypto";
import { HttpError } from "../utils/fetcher";
import { sendNtfy } from "./ntfy";

type Integration = typeof schema.integrations.$inferSelect;

export type SyncErrorCode = NonNullable<Integration["syncError"]>;

/** `detail` is for the server log only: never stored, answered or sent. */
export type SyncFailure = { code: SyncErrorCode; detail: string };

/** `reconnect` needs the member; `temporary` is tried again by itself. */
const KINDS = {
	sign_in: "reconnect",
	rate_limited: "temporary",
	unavailable: "temporary",
	incomplete: "temporary",
	not_set_up: "temporary",
	unexpected: "temporary",
} as const satisfies Record<SyncErrorCode, "reconnect" | "temporary">;

const NAMES = {
	withings: "Withings",
	garmin: "Garmin",
	whoop: "WHOOP",
	manual: "Manual",
} as const satisfies Record<Integration["vendor"], string>;

/** What the member reads about a failure: fixed text, nothing from upstream. */
export const syncErrorMessage = (
	vendor: Integration["vendor"],
	code: SyncErrorCode,
	t: Translator = translator(),
) => t(`sync.${code}`, { name: NAMES[vendor] });

/** The same, for a failed import to keep. */
export const storedSyncError = (
	vendor: Integration["vendor"],
	code: SyncErrorCode,
) => new StoredMessage(`sync.${code}`, { name: NAMES[vendor] });

/** A failed upstream request, read by its HTTP status. */
export function failureFrom(error: unknown): SyncFailure {
	const status = error instanceof HttpError ? error.status : undefined;
	return {
		code:
			status === 401
				? "sign_in"
				: status === 429
					? "rate_limited"
					: "unavailable",
		detail: String(error),
	};
}

/** An integration's sync as the API and MCP tell it; null for WHOOP. */
export function syncState(
	row: Pick<
		Integration,
		"vendor" | "lastSyncAttemptAt" | "syncFailingSince" | "syncError"
	>,
	t: Translator,
) {
	if (row.vendor === "whoop") return null;
	const { vendor, syncError: code } = row;
	const status: "pending" | "ok" | "failing" = code
		? "failing"
		: row.lastSyncAttemptAt
			? "ok"
			: "pending";
	return {
		status,
		lastAttemptAt: row.lastSyncAttemptAt,
		failingSince: row.syncFailingSince,
		error: code
			? { kind: KINDS[code], message: syncErrorMessage(vendor, code, t) }
			: null,
	};
}

/**
 * A failure is told (on Home and through ntfy) once it has lasted this long:
 * most pass by themselves. Time rather than a count, so it fits any interval
 * and a member retrying by hand can't trip it.
 */
export const ALERT_AFTER_HOURS = 24;

/** Whether a sync has been failing long enough to tell the member. */
export const alertDue = (failingSince: Date | null, now = new Date()) =>
	failingSince !== null &&
	now.getTime() - failingSince.getTime() >= ALERT_AFTER_HOURS * 3_600_000;

/**
 * Set along with the new sign-in on a reconnect: what was recorded is about
 * the old one. Left in place, the member would be told to reconnect until
 * the next run, right after doing it.
 */
export const NOT_TRIED_YET = {
	lastSyncAttemptAt: null,
	syncError: null,
	syncFailingSince: null,
	syncAlertedAt: null,
} as const satisfies Partial<Integration>;

type Synced = Pick<Integration, "id" | "userId" | "vendor">;

/**
 * Records how a sync went and tells the member when one has been failing for
 * a while, then when it works again. Never fails the sync for the telling.
 */
export async function recordSync(
	integration: Synced,
	failure: SyncFailure | undefined,
	now = new Date(),
) {
	const t = schema.integrations;
	const [row] = await db
		.update(t)
		.set(
			failure
				? {
						lastSyncAttemptAt: now,
						syncError: failure.code,
						syncFailingSince: sql`coalesce(${t.syncFailingSince}, ${sql.param(now, t.syncFailingSince)})`,
					}
				: {
						lastSyncAttemptAt: now,
						lastSyncSuccessAt: now,
						syncError: null,
						syncFailingSince: null,
					},
		)
		.where(and(eq(t.id, integration.id), eq(t.userId, integration.userId)))
		.returning({
			failingSince: t.syncFailingSince,
			alertedAt: t.syncAlertedAt,
		});
	// Removed while it synced.
	if (!row) return;
	try {
		if (failure) await alertFailing(integration, failure.code, row, now);
		else if (row.alertedAt) await alertRecovered(integration, row.alertedAt);
	} catch (e) {
		// The error's name only: a failed query's message carries its values.
		console.error(
			`sync: alert for ${integration.userId} failed: ${e instanceof Error ? e.name : "unknown error"}`,
		);
	}
}

/** The member's topic and language, when there is also a server to reach it through. */
async function recipientOf(userId: string) {
	if (!ntfyUrl) return null;
	const [user] = await db
		.select({ topic: schema.users.ntfyTopic, locale: schema.users.locale })
		.from(schema.users)
		.where(eq(schema.users.id, userId));
	return user?.topic
		? { topic: decrypt(user.topic), t: translator(user.locale) }
		: null;
}

async function send(
	{ userId, vendor }: Synced,
	topic: string,
	title: string,
	message: string,
) {
	const sent = await sendNtfy(topic, {
		title,
		message,
		click: `${origin}/settings/integrations/${vendor}`,
	});
	if (sent.isErr())
		console.error(`sync: alert for ${userId}: ${sent.error.in(translator())}`);
	return sent.isOk();
}

async function alertFailing(
	integration: Synced,
	code: SyncErrorCode,
	row: { failingSince: Date | null; alertedAt: Date | null },
	now: Date,
) {
	if (row.alertedAt || !alertDue(row.failingSince, now)) return;
	const recipient = await recipientOf(integration.userId);
	if (!recipient) return;
	const { topic, t: say } = recipient;

	const t = schema.integrations;
	// Claimed before sending, so two syncs ending together send one message.
	const [claimed] = await db
		.update(t)
		.set({ syncAlertedAt: now })
		.where(
			and(
				eq(t.id, integration.id),
				isNull(t.syncAlertedAt),
				isNotNull(t.syncFailingSince),
			),
		)
		.returning({ id: t.id });
	if (!claimed) return;

	const name = NAMES[integration.vendor];
	const sent = await send(
		integration,
		topic,
		KINDS[code] === "reconnect"
			? say("sync.needsReconnecting", { name })
			: say("sync.failing", { name }),
		syncErrorMessage(integration.vendor, code, say),
	);
	// Not told: the next run tries again.
	if (!sent)
		await db
			.update(t)
			.set({ syncAlertedAt: null })
			.where(eq(t.id, integration.id));
}

async function alertRecovered(integration: Synced, alertedAt: Date) {
	const t = schema.integrations;
	const [claimed] = await db
		.update(t)
		.set({ syncAlertedAt: null })
		.where(and(eq(t.id, integration.id), isNotNull(t.syncAlertedAt)))
		.returning({ id: t.id });
	if (!claimed) return;
	const recipient = await recipientOf(integration.userId);
	if (!recipient) return;
	const { topic, t: say } = recipient;

	const sent = await send(
		integration,
		topic,
		say("sync.recovered", { name: NAMES[integration.vendor] }),
		say("sync.recoveredMessage"),
	);
	// Not told: the next successful run tries again.
	if (!sent)
		await db
			.update(t)
			.set({ syncAlertedAt: alertedAt })
			.where(and(eq(t.id, integration.id), isNull(t.syncAlertedAt)));
}
