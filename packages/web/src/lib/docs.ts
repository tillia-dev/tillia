/**
 * Where tillia's documentation lives: every "Set up …" link goes through
 * docsUrl, so moving the docs is a one-line change.
 *
 * The docs are sites/docs, a Mintlify site (Mintlify builds and hosts it from
 * the repo). Mintlify serves each page at its slug with no
 * extension (sites/docs/integrations/garmin.mdx is /integrations/garmin),
 * so a page's URL is DOCS_URL/<page>.
 */
export const DOCS_URL = "https://tillia.dev/docs";

/** The pages the app links to: each is a page in sites/docs/docs.json. */
export type DocsPage =
	| "integrations/withings"
	| "integrations/garmin"
	| "integrations/whoop"
	| "features/fitness"
	| "features/documents"
	| "features/mcp"
	| "notifications"
	| "operations"
	| "sync";

export function docsUrl(page: DocsPage) {
	return `${DOCS_URL}/${page}`;
}
