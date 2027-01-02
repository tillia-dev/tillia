/**
 * What the server says, in the reader's language. A request names it in
 * Accept-Language: the web app sends the member's choice, a browser opening
 * a sign-in page its own, and MCP and scripts nothing, so they get English.
 * Only what is sent with no request (ntfy alerts) reads `users.locale`.
 */
import type { Context } from "hono";
import { accepts } from "hono/accepts";
import { createTranslator } from "use-intl/core";
import de from "./de";
import en from "./en";
import es from "./es";
import fr from "./fr";
import it from "./it";
import { DEFAULT_LOCALE, type Locale, locales } from "./locales";
import nl from "./nl";
import pt from "./pt";

/** The English catalogue's shape, with any text in it. */
type Translated<T> = {
	[K in keyof T]: T[K] extends string ? string : Translated<T[K]>;
};
export type Messages = Translated<typeof en>;

const make = (locale: string, messages: Messages) =>
	// Typed as English, so keys and values are checked where they're used.
	createTranslator({ locale, messages: messages as typeof en });

const translators = {
	en: make("en-GB", en),
	fr: make("fr", fr),
	es: make("es", es),
	pt: make("pt-PT", pt),
	de: make("de", de),
	it: make("it", it),
	nl: make("nl", nl),
} satisfies Record<Locale, unknown>;

export type Translator = (typeof translators)["en"];

/** A member who never chose reads English where no request says otherwise. */
export const translator = (locale: Locale | null = DEFAULT_LOCALE) =>
	translators[locale ?? DEFAULT_LOCALE];

/** The language a request asks for: "fr-CA" is French, an unknown one English. */
export const localeOf = (c: Context): Locale =>
	accepts(c, {
		header: "Accept-Language",
		supports: [...locales],
		default: DEFAULT_LOCALE,
		match: (asked) =>
			asked
				.filter((a) => a.q > 0)
				.sort((a, b) => b.q - a.q)
				.map((a) => a.type.toLowerCase().split("-")[0])
				.find((l) => locales.some((known) => known === l)) ?? DEFAULT_LOCALE,
	}) as Locale;

export const translatorOf = (c: Context) => translator(localeOf(c));

/**
 * A message kept for later (a failed import, a document that couldn't be
 * read) is stored as its key and values, and worded when someone reads it.
 * Anything else stored, as before there were languages, is told as it is.
 */
type Key = Parameters<Translator>[0];
type Values = Record<string, string | number>;

const word = (t: Translator, key: string, values?: Values) =>
	(t as unknown as (key: string, values?: Values) => string)(key, values);

export class StoredMessage {
	constructor(
		readonly key: Key,
		readonly values: Values = {},
	) {}
	toString() {
		return JSON.stringify([this.key, this.values]);
	}
	in(t: Translator) {
		return word(t, this.key, this.values);
	}
}

export function tell<T extends string | null>(t: Translator, stored: T) {
	if (!stored?.startsWith("[")) return stored;
	try {
		const [key, values] = JSON.parse(stored) as [Key, Values];
		return t.has(key) ? word(t, key, values) : stored;
	} catch {
		return stored;
	}
}
