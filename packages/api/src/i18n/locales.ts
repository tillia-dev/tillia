/**
 * The languages Tillia speaks; what `users.locale` can hold. Apart from the
 * catalogues, so the database schema can read it without them.
 */
export const locales = ["en", "fr", "es", "pt", "de", "it", "nl"] as const;
export type Locale = (typeof locales)[number];
export const DEFAULT_LOCALE = "en" satisfies Locale;
