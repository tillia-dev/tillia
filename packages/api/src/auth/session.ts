import { and, eq, gt, lte } from "drizzle-orm";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { CookieOptions } from "hono/utils/cookie";
import { authMode, origin, sessionTtlMinutes } from "../config";
import { db } from "../db";
import * as schema from "../db/schema";
import { randomToken, sha256 } from "./page";

/** Who a request is from. `owner`: local mode's TILLIA_ADMIN_EMAIL account. */
export type User = { id: string; email: string; name: string; owner: boolean };

/** A session lasts this long, and is renewed when used in its second half. */
const SESSION_TTL = sessionTtlMinutes * 60 * 1000;

/**
 * Over https the cookie is `__Host-` (Secure, this host only, path /). A
 * LAN install served over plain http can't set either, so there it is a
 * plain `tillia_session`, still HttpOnly and SameSite=Lax: anyone on that
 * network can read it in transit, which is what serving over http means.
 */
export const secure = origin.startsWith("https:");
export const cookiePrefix = secure ? "__Host-" : "";
export const sessionCookie = `${cookiePrefix}tillia_session`;
export const cookieBase: CookieOptions = {
	path: "/",
	httpOnly: true,
	secure,
	sameSite: "Lax",
};

const isOwner = (email: string) =>
	authMode.kind === "local" && email.toLowerCase() === authMode.adminEmail;

export const toUser = (row: {
	id: string;
	email: string;
	name: string;
}): User => ({
	id: row.id,
	email: row.email,
	name: row.name,
	owner: isOwner(row.email),
});

const userColumns = {
	id: schema.users.id,
	email: schema.users.email,
	name: schema.users.name,
};

export async function userById(id: string) {
	const [row] = await db
		.select(userColumns)
		.from(schema.users)
		.where(eq(schema.users.id, id))
		.limit(1);
	return row ? toUser(row) : undefined;
}

/** Signs this browser in as `userId`, replacing whatever session it had. */
export async function startSession(c: Context, userId: string) {
	const previous = getCookie(c, sessionCookie);
	if (previous)
		await db
			.delete(schema.sessions)
			.where(eq(schema.sessions.id, sha256(previous)));
	const token = randomToken();
	const now = new Date();
	await db.delete(schema.sessions).where(lte(schema.sessions.expiresAt, now));
	await db.insert(schema.sessions).values({
		id: sha256(token),
		userId,
		createdAt: now,
		expiresAt: new Date(now.getTime() + SESSION_TTL),
	});
	setCookie(c, sessionCookie, token, {
		...cookieBase,
		maxAge: SESSION_TTL / 1000,
	});
}

/** The session cookie's user, renewing a session past its half-life. */
export async function sessionUser(c: Context) {
	const token = getCookie(c, sessionCookie);
	if (!token) return undefined;
	const id = sha256(token);
	const now = Date.now();
	const [row] = await db
		.select({ ...userColumns, expiresAt: schema.sessions.expiresAt })
		.from(schema.sessions)
		.innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
		.where(
			and(
				eq(schema.sessions.id, id),
				gt(schema.sessions.expiresAt, new Date(now)),
			),
		)
		.limit(1);
	if (!row) {
		deleteCookie(c, sessionCookie, cookieBase);
		return undefined;
	}
	if (row.expiresAt.getTime() - now < SESSION_TTL / 2) {
		await db
			.update(schema.sessions)
			.set({ expiresAt: new Date(now + SESSION_TTL) })
			.where(eq(schema.sessions.id, id));
		setCookie(c, sessionCookie, token, {
			...cookieBase,
			maxAge: SESSION_TTL / 1000,
		});
	}
	return toUser(row);
}

export async function endSession(c: Context) {
	const token = getCookie(c, sessionCookie);
	if (token)
		await db
			.delete(schema.sessions)
			.where(eq(schema.sessions.id, sha256(token)));
	deleteCookie(c, sessionCookie, cookieBase);
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** CSRF: the session cookie only counts on unsafe requests made by tillia's own pages. */
export const sameOrigin = (c: Context) =>
	SAFE_METHODS.has(c.req.method) || c.req.header("origin") === origin;
