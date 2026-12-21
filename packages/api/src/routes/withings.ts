import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { encryptionKey, origin, withingsRedirectUri } from "../config";
import { db } from "../db";
import * as schema from "../db/schema";
import { requireUser } from "../lib/auth";
import { enqueueImport } from "../lib/jobs";
import { WithingsClient } from "../lib/withings/sdk";
import { encrypt } from "../utils/crypto";

// Withings can require 2FA before redirecting back, which routinely takes
// longer than a few seconds - 30s was nowhere near enough and failed real
// logins that were otherwise successful.
const STATE_TTL_MS = 10 * 60 * 1000;

// The callback needs no sign-in, so `state` is all that says whose
// integration it is: signed, it can only be one /connect gave that user.
const signState = (payload: string) =>
	createHmac("sha256", encryptionKey)
		.update(`withings-state:${payload}`)
		.digest("base64url");

/** The user a fresh state from /connect was issued to, or null. */
function verifyState(state: string) {
	const [userId, initiatedAt, signature] = state.split(":");
	if (!userId || !initiatedAt || !signature) return null;
	const expected = Buffer.from(signState(`${userId}:${initiatedAt}`));
	const given = Buffer.from(signature);
	if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
		return null;
	}
	return +initiatedAt + STATE_TTL_MS < Date.now() ? null : userId;
}

const app = new Hono();

export default app
	.get(
		"/callback",
		describeRoute({ tags: ["Withings"], summary: "Withings OAuth callback" }),
		async (c) => {
			const code = c.req.query("code");
			const state = c.req.query("state");
			const returnSearchParams = new URLSearchParams();

			if (!code || !state) {
				returnSearchParams.append("error", "invalid_request");
				returnSearchParams.append("success", "false");

				return c.redirect(
					new URL(
						`/withings/callback?${returnSearchParams.toString()}`,
						origin,
					),
				);
			}

			const userId = verifyState(state);

			if (!userId) {
				returnSearchParams.append("error", "invalid_state");
				returnSearchParams.append("success", "false");

				return c.redirect(
					new URL(
						`/withings/callback?${returnSearchParams.toString()}`,
						origin,
					),
				);
			}

			const client = new WithingsClient();
			const { success, data } = await client.getAuthorizationCode(code);

			if (!success) {
				returnSearchParams.append("error", "internal_error");
				returnSearchParams.append("success", "false");

				return c.redirect(
					new URL(
						`/withings/callback?${returnSearchParams.toString()}`,
						origin,
					),
				);
			}

			const [created] = await db
				.insert(schema.integrations)
				.values({
					vendor: "withings",
					accessToken: encrypt(data.access_token),
					refreshToken: encrypt(data.refresh_token),
					externalUserId: data.userid.toString(),
					scope: data.scope,
					expiresAt: new Date(Date.now() + data.expires_in * 1000),
					userId,
				})
				.returning();
			// The history import runs in the background (lib/jobs.ts).
			if (created) await enqueueImport(created);

			returnSearchParams.append("success", "true");

			return c.redirect(
				new URL(`/withings/callback?${returnSearchParams.toString()}`, origin),
			);
		},
	)
	.get(
		"/connect",
		describeRoute({ tags: ["Withings"], summary: "Connect Withings" }),
		requireUser,
		async (c) => {
			const userId = c.var.user.id;

			const [integration] = await db
				.select()
				.from(schema.integrations)
				.where(
					and(
						eq(schema.integrations.vendor, "withings"),
						eq(schema.integrations.userId, userId),
					),
				)
				.limit(1);

			if (integration) {
				return c.json({ error: "User already connected" }, 400);
			}

			const searchParams = new URLSearchParams();

			searchParams.append("response_type", "code");
			searchParams.append("client_id", Bun.env.WITHINGS_CLIENT_ID ?? "");
			searchParams.append("scope", "user.metrics");
			searchParams.append("redirect_uri", withingsRedirectUri);
			const initiated = `${userId}:${Date.now()}`;
			searchParams.append("state", `${initiated}:${signState(initiated)}`);

			return c.json({
				url: `https://account.withings.com/oauth2_user/authorize2?${searchParams.toString()}`,
			});
		},
	);
