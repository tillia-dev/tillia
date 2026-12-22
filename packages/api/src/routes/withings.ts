import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { sessionUser } from "../auth/session";
import { encryptionKey, origin, withingsRedirectUri } from "../config";
import { db } from "../db";
import * as schema from "../db/schema";
import { requireUser } from "../lib/auth";
import { enqueueCatchUp, enqueueImport } from "../lib/jobs";
import { NOT_TRIED_YET } from "../lib/sync-status";
import { WithingsClient } from "../lib/withings/sdk";
import { encrypt } from "../utils/crypto";

// Withings can require 2FA before redirecting back, which routinely takes
// longer than a few seconds - 30s was nowhere near enough and failed real
// logins that were otherwise successful.
const STATE_TTL_MS = 10 * 60 * 1000;

// `state` says whose integration the callback is for: signed, it can only be
// one /connect gave that user, and the browser must be signed in as them.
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

/** To the web app's result page. */
const backToApp = (c: Context, error?: string) =>
	c.redirect(
		new URL(
			`/withings/callback?${new URLSearchParams(
				error ? { error, success: "false" } : { success: "true" },
			)}`,
			origin,
		),
	);

export default app
	.get(
		"/callback",
		describeRoute({
			tags: ["Withings"],
			summary: "Withings OAuth callback",
			description:
				"Where Withings sends the browser back. It must hold the session of the member who started the connection. When WITHINGS_REDIRECT_URI is on another host, it first redirects to this one.",
			responses: {
				302: {
					description:
						"To the app's result page, with success or an error code (invalid_request, access_denied, invalid_state, wrong_member, other_account, internal_error)",
				},
			},
		}),
		async (c) => {
			const code = c.req.query("code");
			const state = c.req.query("state");
			const denied = c.req.query("error");

			// Registered on another host: the session cookie isn't sent there.
			// Decided from config, and once, so it can't loop.
			if (
				new URL(withingsRedirectUri).origin !== origin &&
				c.req.query("relayed") !== "1"
			) {
				const here = new URL("/api/withings/callback", origin);
				for (const [name, value] of Object.entries({
					code,
					state,
					error: denied,
				}))
					if (value !== undefined) here.searchParams.set(name, value);
				here.searchParams.set("relayed", "1");
				return c.redirect(here);
			}

			if (!code || !state)
				return backToApp(
					c,
					denied === "access_denied" ? "access_denied" : "invalid_request",
				);

			const userId = verifyState(state);
			if (!userId) return backToApp(c, "invalid_state");

			// Before the code is spent: a state sent to someone else must not
			// link their Withings account to the member who made it.
			if ((await sessionUser(c))?.id !== userId)
				return backToApp(c, "wrong_member");

			const client = new WithingsClient();
			const { success, data } = await client.getAuthorizationCode(code);
			if (!success) return backToApp(c, "internal_error");

			const [existing] = await db
				.select()
				.from(schema.integrations)
				.where(
					and(
						eq(schema.integrations.vendor, "withings"),
						eq(schema.integrations.userId, userId),
					),
				)
				.limit(1);
			const externalUserId = data.userid.toString();
			// Two people's weighings must not end up in one history.
			if (
				existing?.externalUserId &&
				existing.externalUserId !== externalUserId
			)
				return backToApp(c, "other_account");

			const connection = {
				accessToken: encrypt(data.access_token),
				refreshToken: encrypt(data.refresh_token),
				externalUserId,
				scope: data.scope,
				expiresAt: new Date(Date.now() + data.expires_in * 1000),
			};
			// The history import runs in the background (lib/jobs.ts).
			if (existing) {
				await db
					.update(schema.integrations)
					.set({ ...connection, ...NOT_TRIED_YET })
					.where(
						and(
							eq(schema.integrations.id, existing.id),
							eq(schema.integrations.userId, userId),
						),
					);
				await enqueueCatchUp(existing);
			} else {
				const [created] = await db
					.insert(schema.integrations)
					.values({ vendor: "withings", ...connection, userId })
					.returning();
				if (created) await enqueueImport(created);
			}

			return backToApp(c);
		},
	)
	.get(
		"/connect",
		describeRoute({
			tags: ["Withings"],
			summary: "Connect or reconnect Withings",
			description:
				"The Withings authorization URL to open. When already connected, finishing it replaces the tokens and keeps the data; it must be the same Withings account.",
		}),
		requireUser,
		async (c) => {
			const userId = c.var.user.id;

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
