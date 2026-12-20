import type { Context } from "hono";
import { getConnInfo } from "hono/bun";

/**
 * At most `limit` hits per key in a `windowMs` window, counted in memory
 * (one process; a restart forgets). Enough to make guessing a password
 * through the sign-in form hopeless without locking anyone out for long.
 */
export function rateLimit(limit: number, windowMs: number) {
	const windows = new Map<string, { count: number; resetAt: number }>();
	return {
		/** Seconds until `key` may try again; 0 if it may now. */
		retryAfter(key: string, now = Date.now()) {
			const w = windows.get(key);
			if (!w || w.resetAt <= now || w.count < limit) return 0;
			return Math.ceil((w.resetAt - now) / 1000);
		},
		hit(key: string, now = Date.now()) {
			// Forget finished windows now and then, so the map stays small.
			if (windows.size > 10_000)
				for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
			let w = windows.get(key);
			if (!w || w.resetAt <= now) {
				w = { count: 0, resetAt: now + windowMs };
				windows.set(key, w);
			}
			w.count++;
		},
		reset(key: string) {
			windows.delete(key);
		},
	};
}

/**
 * The caller's address: the first X-Forwarded-For entry when a reverse proxy
 * set one, else the socket's. A caller that forges the header only escapes
 * the per-address limit, never the per-email one.
 */
export function clientIp(c: Context) {
	const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
	if (forwarded) return forwarded;
	try {
		return getConnInfo(c).remote.address ?? "unknown";
	} catch {
		// No socket (requests made in-process, as the tests and MCP do).
		return "unknown";
	}
}
