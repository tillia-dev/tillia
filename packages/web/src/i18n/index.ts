/**
 * What the app says, in the member's language. One language is active at a
 * time for the whole page, so `t` and the formatters are plain functions that
 * work anywhere, tables in lib/ included. Changing it draws the app afresh
 * (routes/__root.tsx), so only what is worked out once, as a module loads,
 * would be left behind: such tables use getters.
 */
import type { Locale as Calendar } from "date-fns";
import { enGB } from "date-fns/locale/en-GB";
import type { InferResponseType } from "hono/client";
import { useSyncExternalStore } from "react";
import { createTranslator } from "use-intl/core";
import type { client } from "@/lib/hono";
import en from "./en";

/** A language the server can keep for a member. */
export type Locale = NonNullable<
	InferResponseType<typeof client.api.me.$get, 200>["locale"]
>;

/** The English catalogue's shape, with any text in it. */
type Translated<T> = {
	[K in keyof T]: T[K] extends string ? string : Translated<T[K]>;
};
export type Messages = Translated<typeof en>;

type Language = {
	/** Its own name, as someone who reads it looks for it. */
	name: string;
	/** How it writes dates and numbers, and the page's `lang`. */
	tag: string;
	/** Fetched when it's needed; English comes with the app. */
	load: () => Promise<{ default: Messages; calendar: Calendar }>;
};

export const LANGUAGES: Record<Locale, Language> = {
	en: {
		name: "English",
		tag: "en-GB",
		load: () => Promise.resolve({ default: en, calendar: enGB }),
	},
	fr: { name: "Français", tag: "fr", load: () => import("./fr") },
	es: { name: "Español", tag: "es", load: () => import("./es") },
	// European. Listed as "pt": a browser's language is matched on what comes
	// before the "-".
	pt: { name: "Português", tag: "pt-PT", load: () => import("./pt") },
	de: { name: "Deutsch", tag: "de", load: () => import("./de") },
	it: { name: "Italiano", tag: "it", load: () => import("./it") },
	nl: { name: "Nederlands", tag: "nl", load: () => import("./nl") },
};

export const LOCALES = Object.keys(LANGUAGES) as Locale[];

const make = (tag: string, messages: Messages) =>
	// Typed as English, so keys and values are checked where they're used.
	createTranslator({ locale: tag, messages: messages as typeof en });
type Translator = ReturnType<typeof make>;

let active: {
	locale: Locale;
	tag: string;
	calendar: Calendar;
	translate: Translator;
} = {
	locale: "en",
	tag: LANGUAGES.en.tag,
	calendar: enGB,
	translate: make(LANGUAGES.en.tag, en),
};

/**
 * A message: `t("home.title")`, `t("common.days", { n })`, and `t.rich` for
 * one with markup in it.
 */
export const t: Translator = new Proxy(active.translate, {
	// Loosely typed: its real signature is a union too large for Reflect's.
	apply: (_, self, args) =>
		Reflect.apply(active.translate as unknown as () => string, self, args),
	get: (_, key) => Reflect.get(active.translate, key),
});

export const locale = () => active.locale;
/** For Intl: "en-GB", "fr". */
export const tag = () => active.tag;
/** For the date picker's month and weekday names. */
export const calendar = () => active.calendar;

const listeners = new Set<() => void>();
/** Runs after the language changed. */
export function onLocaleChange(listener: () => void) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

/** The active language, for what has to redraw when it changes. */
export const useLocale = () => useSyncExternalStore(onLocaleChange, locale);

let wanted: Locale = "en";

/** Makes a language the page's. Keeps the one it has if it can't be fetched. */
export async function setLocale(next: Locale) {
	wanted = next;
	if (next === active.locale) return;
	const { tag, load } = LANGUAGES[next];
	const loaded = await load().catch(() => undefined);
	// Another was asked for while this one was on its way.
	if (!loaded || wanted !== next) return;
	active = {
		locale: next,
		tag,
		calendar: loaded.calendar,
		translate: make(tag, loaded.default),
	};
	// Tests have no document.
	if (typeof document !== "undefined") document.documentElement.lang = tag;
	for (const listener of listeners) listener();
}

const isLocale = (value: string | null | undefined): value is Locale =>
	value != null && Object.hasOwn(LANGUAGES, value);

/** The first of the browser's languages Tillia speaks. */
export const browserLocale = (
	languages: readonly string[] = navigator.languages,
): Locale =>
	languages
		.map((l) => l.toLowerCase().split("-")[0])
		.find((l): l is Locale => isLocale(l)) ?? "en";

/**
 * The last member's choice, kept in this browser: the app opens in it before
 * the profile arrives, and sign-in is still in it after signing out.
 */
const KEY = "tillia-locale";

/** The language to open in. */
export function startingLocale(): Locale {
	try {
		const kept = localStorage.getItem(KEY);
		if (isLocale(kept)) return kept;
	} catch {
		// Storage is off: the browser's language will do.
	}
	return browserLocale();
}

/** Follows a member's profile: their choice, or the browser's until they make one. */
export function followMember(choice: Locale | null) {
	try {
		if (choice) localStorage.setItem(KEY, choice);
		else localStorage.removeItem(KEY);
	} catch {
		// Storage is off: it's asked of the profile each time.
	}
	return setLocale(choice ?? browserLocale());
}
