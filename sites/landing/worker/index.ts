// tillia.dev: the static landing page, plus the docs at /docs.
//
// The docs are Mintlify (sites/docs), hosted at the /docs subpath. This
// forwards /docs* to Mintlify, following
// https://mintlify.com/docs/deploy/cloudflare. Everything else is the static
// build in ./dist. The old docs.tillia.dev host redirects here, path kept.

const MINTLIFY = "xx-ce0d2793.mintlify.site";
const SITE = "tillia.dev";

interface Env {
	ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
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

		return env.ASSETS.fetch(request);
	},
};
