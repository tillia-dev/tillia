/**
 * Members of one Tillia needn't share a language, so what the server says
 * follows the request, never the server: a French browser reads French, and
 * whatever names no language (MCP, scripts) keeps the English it was built
 * against.
 */
import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import {
	localeOf,
	StoredMessage,
	tell,
	translator,
	translatorOf,
} from "../src/i18n";
import de from "../src/i18n/de";
import en from "../src/i18n/en";
import es from "../src/i18n/es";
import fr from "../src/i18n/fr";
import it from "../src/i18n/it";
import type { Locale } from "../src/i18n/locales";
import deMarkers from "../src/i18n/markers.de";
import esMarkers from "../src/i18n/markers.es";
import frMarkers from "../src/i18n/markers.fr";
import itMarkers from "../src/i18n/markers.it";
import nlMarkers from "../src/i18n/markers.nl";
import ptMarkers from "../src/i18n/markers.pt";
import nl from "../src/i18n/nl";
import pt from "../src/i18n/pt";
import { markers } from "../src/lib/markers";
import { breakable, mismatches } from "./catalogue";

const asked = async (language?: string) => {
	const app = new Hono().get("/", (c) =>
		c.text(`${localeOf(c)} ${translatorOf(c)("errors.notFound")}`),
	);
	const res = await app.request("/", {
		headers: language ? { "Accept-Language": language } : {},
	});
	return res.text();
};

describe("the language of an answer", () => {
	test.each([
		["fr", "fr Introuvable"],
		["fr-CA,fr;q=0.9,en;q=0.8", "fr Introuvable"],
		// The order a browser lists them in isn't the order they're wanted in.
		["en;q=0.5,fr", "fr Introuvable"],
		["en-US,en;q=0.9,fr;q=0.8", "en Not found"],
		["pt-PT", "pt Não encontrado"],
		// Refused outright.
		["fr;q=0", "en Not found"],
		["ja", "en Not found"],
		["*", "en Not found"],
	])("%s", async (header, answer) => {
		expect(await asked(header)).toBe(answer);
	});

	test("English when nothing is asked for, as MCP and scripts do", async () => {
		expect(await asked()).toBe("en Not found");
	});
});

// A language missing here fails the typecheck.
const translations = {
	fr: { server: fr, named: frMarkers },
	es: { server: es, named: esMarkers },
	pt: { server: pt, named: ptMarkers },
	de: { server: de, named: deMarkers },
	it: { server: it, named: itMarkers },
	nl: { server: nl, named: nlMarkers },
} satisfies Record<Exclude<Locale, "en">, unknown>;

describe.each(Object.entries(translations))("%s", (_, { server, named }) => {
	test("takes the same values as the English, and parses", () => {
		expect(mismatches(en, server)).toEqual([]);
	});

	test("never breaks a line before its punctuation", () => {
		expect(breakable(server)).toEqual([]);
		expect(breakable(named as Record<string, never>)).toEqual([]);
	});

	// An untranslated marker would fall back to English in the middle of a
	// translated page: adding one to the catalogue means naming it here too.
	test("names and explains every blood marker, and no other", () => {
		expect(Object.keys(named).sort()).toEqual(markers.map((m) => m.key).sort());
	});
});

describe("a stored failure", () => {
	const stored = String(
		new StoredMessage("reader.statusWhy", { status: 502, why: "down" }),
	);

	test("is worded for whoever reads it, not for whoever caused it", () => {
		expect(tell(translator("en"), stored)).toBe(
			"The reading service said 502: down",
		);
		expect(tell(translator("fr"), stored)).toContain("a répondu 502");
	});

	test("from before there were languages is told as it is", () => {
		for (const old of ["The answer wasn't JSON", "[object Object]", '["x"]'])
			expect(tell(translator("fr"), old)).toBe(old);
		expect(tell(translator("fr"), null)).toBeNull();
	});
});
