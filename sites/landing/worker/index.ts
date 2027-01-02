// tillia.dev: the static landing page, plus the docs at /docs.
//
// The docs are Mintlify (sites/docs), hosted at the /docs subpath. This
// forwards /docs* to Mintlify, following
// https://mintlify.com/docs/deploy/cloudflare. Everything else is the static
// build in ./dist. The old docs.tillia.dev host redirects here, path kept.
//
// /api/version is the update check every Tillia server makes once a day
// (packages/api/src/lib/update-check.ts). It answers with the latest release,
// and adds one to that day's total for the version that asked. What this
// Worker keeps is promised in sites/docs/operations.mdx: no address, no
// header, no row per request. wrangler.jsonc keeps requests out of its logs
// too. /api/usage is in usage.ts.

import { type Database, deleteOld, usage, utcDay, VERSION } from "./usage";

const MINTLIFY = "xx-ce0d2793.mintlify.site";
const SITE = "tillia.dev";
// release-please's record of the latest release.
const RELEASES =
	"https://raw.githubusercontent.com/tillia-dev/tillia/main/.release-please-manifest.json";

interface Env {
	ASSETS: { fetch(request: Request): Promise<Response> };
	STATS: Database;
}

interface Context {
	waitUntil(promise: Promise<unknown>): void;
}

async function countCheck(env: Env, version: string) {
	try {
		await env.STATS.prepare(
			`INSERT INTO update_checks (day, version, checks) VALUES (?, ?, 1)
			ON CONFLICT (day, version) DO UPDATE SET checks = checks + 1`,
		)
			.bind(utcDay(), version)
			.run();
	} catch (error) {
		// The count is ours, the answer is theirs: failing one keeps the other.
		console.error("update check not counted:", error);
	}
}

async function latestVersion() {
	try {
		// Cached at the edge for an hour, as GitHub limits requests by address; an
		// error isn't, or every server asking in that hour would get it too.
		const cacheTtlByStatus = { "200-299": 3600, "300-599": -1 };
		const init = { cf: { cacheEverything: true, cacheTtlByStatus } };
		const res = await fetch(RELEASES, init as RequestInit);
		if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
		const releases = (await res.json()) as Record<string, string>;
		const latest = releases["."];
		if (!latest) throw new Error("no version in release-please's manifest");
		// The bare version, as in 0.6.0: what Bun.semver takes.
		return new Response(latest, { headers: { "Cache-Control": "no-store" } });
	} catch (error) {
		console.error("latest version unknown:", error);
		return new Response("Latest version unknown", { status: 502 });
	}
}

export default {
	async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
		const url = new URL(request.url);

		if (url.hostname === `docs.${SITE}`) {
			const path = url.pathname === "/" ? "" : url.pathname;
			return Response.redirect(`https://${SITE}/docs${path}${url.search}`, 301);
		}

		if (url.pathname === "/docs" || url.pathname.startsWith("/docs/")) {
			url.hostname = MINTLIFY;
			const proxied = new Request(url, request);
			proxied.headers.set("Host", MINTLIFY);
			proxied.headers.set("X-Forwarded-Host", SITE);
			proxied.headers.set("X-Forwarded-Proto", "https");
			const ip = request.headers.get("CF-Connecting-IP");
			if (ip) proxied.headers.set("CF-Connecting-IP", ip);
			return fetch(proxied);
		}

		if (url.pathname === "/api/version") {
			// Only what a Tillia server sends counts, so the table can't be made to
			// hold anything but a version.
			const version = url.searchParams.get("v") ?? "";
			if (request.method === "GET" && VERSION.test(version))
				ctx.waitUntil(countCheck(env, version));
			return latestVersion();
		}

		if (url.pathname === "/api/usage") return usage(request, env.STATS);

		return env.ASSETS.fetch(request);
	},

	async scheduled(_event: unknown, env: Env) {
		await deleteOld(env.STATS);
	},
};
