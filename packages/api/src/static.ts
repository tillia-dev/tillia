import { stat } from "node:fs/promises";
import { join, normalize } from "node:path";
import type { Context } from "hono";

/** Vite's hashed output: a new build has new names, so a file never changes. */
const IMMUTABLE = "public, max-age=31536000, immutable";
/**
 * Everything else (index.html, sw.js, the manifest, icons) is revalidated on
 * every load, so a deploy reaches the browser and its service worker at once.
 */
const REVALIDATE = "no-cache";

async function isFile(path: string) {
	try {
		return (await stat(path)).isFile();
	} catch {
		return false;
	}
}

/**
 * The built web app from `root`, and index.html for any other path
 * (client-side routes) except under /assets: a hashed file that isn't there
 * is from another build, and answering it with index.html would hand the
 * browser HTML as a script.
 */
export function spa(root: string) {
	const index = join(root, "index.html");
	return async (c: Context) => {
		let decoded: string;
		try {
			decoded = decodeURIComponent(c.req.path);
		} catch {
			// A malformed escape (/%E0) names no file and no route.
			return c.text("Bad request", 400);
		}
		// normalize() after the leading "/" keeps the path inside root: URL
		// parsing has already resolved "..", and this catches encoded ones.
		const path = join(root, normalize(decoded));
		if (path.startsWith(`${root}/`) && (await isFile(path))) {
			return new Response(Bun.file(path), {
				headers: {
					"Cache-Control": c.req.path.startsWith("/assets/")
						? IMMUTABLE
						: REVALIDATE,
				},
			});
		}
		if (c.req.path.startsWith("/assets/")) {
			return c.text("Not found", 404);
		}
		return new Response(Bun.file(index), {
			headers: { "Cache-Control": REVALIDATE },
		});
	};
}
