/**
 * Local mode: tillia's own accounts. The owner is the account whose email
 * is TILLIA_ADMIN_EMAIL; everyone else comes in through an invite link the
 * owner made, and sets their own password. Passwords are argon2id
 * (Bun.password).
 */
import { join } from "node:path";
import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import type { Context } from "hono";
import { authMode, dataDir, MIN_PASSWORD, origin } from "../config";
import { db } from "../db";
import * as schema from "../db/schema";
import { translatorOf } from "../i18n";
import { hashApiKey } from "../lib/api-key";
import { forgetGarminAccount } from "../lib/garmin/accounts";
import { generateApiKey, id } from "../utils/id";
import { nameFromEmail } from "./name";
import { randomToken, sha256 } from "./page";
import { clientIp, rateLimit } from "./rate-limit";
import { sameOrigin, startSession } from "./session";

const INVITE_TTL = 7 * 24 * 60 * 60 * 1000;
const WINDOW = 15 * 60 * 1000;
/** Failed sign-ins per address, then per email, in 15 minutes. */
const perIp = rateLimit(20, WINDOW);
const perEmail = rateLimit(5, WINDOW);

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

const hashPassword = (password: string) =>
	Bun.password.hash(password, { algorithm: "argon2id" });

/** False for an empty or foreign hash (rows made in OIDC mode have ""). */
async function passwordMatches(password: string, hash: string) {
	if (!hash) return false;
	try {
		return await Bun.password.verify(password, hash);
	} catch {
		return false;
	}
}

/** Compared against when there is no such account, so a miss takes as long as a wrong password. */
const dummyHash = hashPassword(randomToken());

const byEmail = async (email: string) => {
	const [row] = await db
		.select({ id: schema.users.id, password: schema.users.password })
		.from(schema.users)
		.where(sql`lower(${schema.users.email}) = ${email}`)
		.limit(1);
	return row;
};

const newUser = async (email: string, name: string, password: string) => {
	const userId = id();
	await db.insert(schema.users).values({
		id: userId,
		email,
		name,
		password: await hashPassword(password),
		// A key nobody is shown: the profile page makes one to use.
		apiKeyHash: hashApiKey(generateApiKey()),
	});
	return userId;
};

/**
 * At every start: the owner's account exists and TILLIA_ADMIN_PASSWORD
 * signs in to it. The variable is the owner's password, so changing it (a
 * forgotten password, a leak) takes effect at the next start and signs the
 * owner out everywhere.
 */
export async function ensureOwner() {
	if (authMode.kind !== "local") return;
	const { adminEmail, adminPassword } = authMode;
	const owner = await byEmail(adminEmail);
	if (!owner) {
		await newUser(adminEmail, nameFromEmail(adminEmail), adminPassword);
		console.log(`Owner account ${adminEmail} created`);
		return;
	}
	if (await passwordMatches(adminPassword, owner.password)) return;
	await db
		.update(schema.users)
		.set({ password: await hashPassword(adminPassword) })
		.where(eq(schema.users.id, owner.id));
	await db.delete(schema.sessions).where(eq(schema.sessions.userId, owner.id));
	console.log(`Owner ${adminEmail}: password set from TILLIA_ADMIN_PASSWORD`);
}

const tooMany = (c: Context, seconds: number) => {
	c.header("Retry-After", String(seconds));
	return c.json(
		{ error: "rate_limited", message: translatorOf(c)("auth.tooMany") },
		429,
	);
};

const crossOrigin = (c: Context) =>
	c.json(
		{ error: "bad_origin", message: translatorOf(c)("auth.crossOrigin") },
		403,
	);

async function credentials(c: Context) {
	const body = (await c.req.json().catch(() => null)) as Record<
		string,
		unknown
	> | null;
	return body ?? {};
}

/** POST /auth/login: email and password, rate-limited per address and per email. */
export async function login(c: Context) {
	if (!sameOrigin(c)) return crossOrigin(c);
	const body = await credentials(c);
	const email =
		typeof body.email === "string" ? normalizeEmail(body.email) : "";
	const password = typeof body.password === "string" ? body.password : "";
	if (!email || !password)
		return c.json(
			{
				error: "invalid_request",
				message: translatorOf(c)("auth.emailAndPassword"),
			},
			400,
		);
	const ip = clientIp(c);
	const wait = Math.max(perIp.retryAfter(ip), perEmail.retryAfter(email));
	if (wait > 0) return tooMany(c, wait);

	const user = await byEmail(email);
	const ok = await passwordMatches(
		password,
		user?.password ?? (await dummyHash),
	);
	if (!user || !ok) {
		perIp.hit(ip);
		perEmail.hit(email);
		return c.json(
			{
				error: "invalid_credentials",
				message: translatorOf(c)("auth.wrongPassword"),
			},
			401,
		);
	}
	perEmail.reset(email);
	await startSession(c, user.id);
	return c.body(null, 204);
}

const openInvite = (token: string) =>
	and(
		eq(schema.invites.id, sha256(token)),
		isNull(schema.invites.usedAt),
		gt(schema.invites.expiresAt, new Date()),
	);

const goneInvite = (c: Context) =>
	c.json(
		{
			error: "invite_gone",
			message: translatorOf(c)("auth.inviteGone"),
		},
		404,
	);

/** GET /auth/invites/:token: who it is for, while it can still be used. */
export async function readInvite(c: Context) {
	const [invite] = await db
		.select({
			email: schema.invites.email,
			expiresAt: schema.invites.expiresAt,
		})
		.from(schema.invites)
		.where(openInvite(c.req.param("token") ?? ""))
		.limit(1);
	return invite ? c.json(invite) : goneInvite(c);
}

/** POST /auth/invites/:token: name and password; spends the link and signs in. */
export async function acceptInvite(c: Context) {
	if (!sameOrigin(c)) return crossOrigin(c);
	const t = translatorOf(c);
	const body = await credentials(c);
	const name = typeof body.name === "string" ? body.name.trim() : "";
	const password = typeof body.password === "string" ? body.password : "";
	if (!name)
		return c.json(
			{ error: "invalid_request", message: t("auth.yourName") },
			400,
		);
	if (password.length < MIN_PASSWORD)
		return c.json(
			{
				error: "weak_password",
				message: t("auth.weakPassword", { min: MIN_PASSWORD }),
			},
			400,
		);
	// Spent before anything else: of two acceptances at once, one wins.
	const [invite] = await db
		.update(schema.invites)
		.set({ usedAt: new Date() })
		.where(openInvite(c.req.param("token") ?? ""))
		.returning({ email: schema.invites.email });
	if (!invite) return goneInvite(c);
	if (await byEmail(invite.email))
		return c.json(
			{ error: "taken", message: t("auth.taken", { email: invite.email }) },
			409,
		);
	const userId = await newUser(invite.email, name, password);
	await startSession(c, userId);
	return c.body(null, 204);
}

/** The owner's view of who is in, and which invites are still open. */
export async function listMembers() {
	const members = await db
		.select({
			id: schema.users.id,
			email: schema.users.email,
			name: schema.users.name,
			createdAt: schema.users.createdAt,
		})
		.from(schema.users)
		.orderBy(schema.users.createdAt);
	const invites = await db
		.select({
			id: schema.invites.id,
			email: schema.invites.email,
			expiresAt: schema.invites.expiresAt,
		})
		.from(schema.invites)
		.where(
			and(
				isNull(schema.invites.usedAt),
				gt(schema.invites.expiresAt, new Date()),
			),
		)
		.orderBy(schema.invites.expiresAt);
	return {
		members: members.map((m) => ({
			...m,
			owner:
				authMode.kind === "local" &&
				normalizeEmail(m.email) === authMode.adminEmail,
		})),
		invites,
	};
}

/** A single-use link for `email`, valid for a week; its token is only in the answer. */
export async function createInvite(email: string) {
	if (await byEmail(email)) return { taken: true as const };
	const token = randomToken();
	const now = new Date();
	const expiresAt = new Date(now.getTime() + INVITE_TTL);
	const inviteId = sha256(token);
	await db
		.insert(schema.invites)
		.values({ id: inviteId, email, createdAt: now, expiresAt });
	return { id: inviteId, email, expiresAt, url: `${origin}/invite/${token}` };
}

export async function withdrawInvite(inviteId: string) {
	const gone = await db
		.delete(schema.invites)
		.where(and(eq(schema.invites.id, inviteId), isNull(schema.invites.usedAt)))
		.returning({ id: schema.invites.id });
	return gone.length > 0;
}

/**
 * Removes a member and everything that is theirs: sessions, MCP grants,
 * integrations, every reading, their documents (rows and files), import
 * jobs, invites to their email and saved Garmin sessions. Nothing
 * of theirs stays behind to be read by whoever gets the id next.
 */
export async function removeMember(userId: string) {
	const files = await db
		.select({ filePath: schema.documents.filePath })
		.from(schema.documents)
		.where(eq(schema.documents.userId, userId));
	const garminAccounts = await db
		.select({ id: schema.integrations.id })
		.from(schema.integrations)
		.where(
			and(
				eq(schema.integrations.userId, userId),
				eq(schema.integrations.vendor, "garmin"),
			),
		);
	// bun:sqlite transactions are synchronous: every statement runs here.
	const removed = db.transaction((tx) => {
		const activityIds = tx
			.select({ id: schema.activities.id })
			.from(schema.activities)
			.where(eq(schema.activities.userId, userId))
			.all()
			.map((a) => a.id);
		if (activityIds.length > 0)
			tx.delete(schema.activityDetails)
				.where(inArray(schema.activityDetails.activityId, activityIds))
				.run();
		for (const table of [
			schema.featureFlags,
			schema.labResults,
			schema.documents,
			schema.cycleDays,
			schema.sleepNights,
			schema.activities,
			schema.observations,
			schema.integrations,
			schema.jobs,
			schema.sessions,
			schema.oauthCodes,
			schema.oauthTokens,
		])
			tx.delete(table).where(eq(table.userId, userId)).run();
		const users = tx
			.delete(schema.users)
			.where(eq(schema.users.id, userId))
			.returning({ email: schema.users.email })
			.all();
		for (const { email } of users)
			tx.delete(schema.invites)
				.where(eq(schema.invites.email, normalizeEmail(email)))
				.run();
		return users;
	});
	if (removed.length === 0) return false;
	for (const { id } of garminAccounts) await forgetGarminAccount(id);
	for (const { filePath } of files)
		await Bun.file(join(dataDir, filePath))
			.delete()
			.catch(() => {});
	return true;
}
