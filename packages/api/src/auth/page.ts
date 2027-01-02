/** The few pages the server itself renders, and helpers its routes share. */
import { createHash } from "node:crypto";
import type { Locale } from "../i18n/locales";

export const sha256 = (value: string) =>
	createHash("sha256").update(value).digest("hex");

/** 32 random bytes, base64url: sessions, invites, codes and tokens. */
export const randomToken = () =>
	Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");

/**
 * Only a path on this app, as the browser will read it: resolved against the
 * origin the way a Location header is (which strips tabs and newlines, so
 * `/\t/evil.example` is `//evil.example`), and re-serialized, so what goes in
 * the header is the normalized, percent-encoded form.
 */
export function safeReturnTo(value: string | undefined, origin: string) {
	if (!value?.startsWith("/")) return "/";
	const url = new URL(value, origin);
	return url.origin === origin ? url.pathname + url.search + url.hash : "/";
}

const escapeHtml = (s: string) =>
	s.replace(
		/[&<>"']/g,
		(ch) =>
			({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
				ch
			] ?? ch,
	);

/**
 * The base theme's neutral tokens (web's styles/globals.css), light and dark by the
 * system's preference, and its system font: nothing to fetch, from an app
 * whose sign-in is the thing that isn't working.
 */
const PAGE_STYLE = `:root{color-scheme:light dark;--bg:oklch(0.985 0 0);--fg:oklch(0.145 0 0);--card:oklch(1 0 0);--muted:oklch(0.556 0 0);--border:oklch(0.922 0 0);--primary:oklch(0.205 0 0);--primary-fg:oklch(0.985 0 0)}
@media (prefers-color-scheme:dark){:root{--bg:oklch(0.145 0 0);--fg:oklch(0.985 0 0);--card:oklch(0.205 0 0);--muted:oklch(0.708 0 0);--border:oklch(1 0 0 / 10%);--primary:oklch(0.922 0 0);--primary-fg:oklch(0.205 0 0)}}
body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:1rem;box-sizing:border-box;background:var(--bg);color:var(--fg);font:14px/1.5 ui-sans-serif,system-ui,-apple-system,sans-serif}
main{width:100%;max-width:24rem;box-sizing:border-box;padding:1.5rem;border:1px solid var(--border);border-radius:1rem;background:var(--card)}
h1{margin:0 0 .25rem;font-size:1rem;font-weight:600}
p{margin:0;color:var(--muted)}
a{display:inline-flex;align-items:center;height:2.25rem;margin-top:1.25rem;padding:0 1rem;border-radius:999px;background:var(--primary);color:var(--primary-fg);font-weight:500;text-decoration:none}`;

/**
 * A page for the few answers a person sees directly (a sign-in that failed,
 * an OAuth request that can't go back to its client), standing alone: no
 * scripts and no app bundle to lean on. `action` is the way on.
 */
export function page(
	locale: Locale,
	app: string,
	message: string,
	action?: { label: string; href: string },
) {
	const link = action
		? `<a href="${escapeHtml(action.href)}">${escapeHtml(action.label)}</a>`
		: "";
	return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(app)}</title><style>${PAGE_STYLE}</style></head><body><main><h1>${escapeHtml(app)}</h1><p>${escapeHtml(message)}</p>${link}</main></body></html>`;
}
