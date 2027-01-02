/**
 * What a translation must share with the English it stands in for. A missing
 * key already fails the typecheck; what it can't see is inside the text: a
 * value under another name shows the reader "{naem}" or nothing at all, and
 * a broken plural shows them the key. The web app's catalogues are held to
 * it too.
 */
import {
	type MessageFormatElement,
	parse,
	TYPE,
} from "@formatjs/icu-messageformat-parser";

type Catalogue = { [key: string]: string | Catalogue };

export function flatten(catalogue: Catalogue, prefix = ""): [string, string][] {
	return Object.entries(catalogue).flatMap(([key, value]) =>
		typeof value === "string"
			? [[prefix + key, value] as [string, string]]
			: flatten(value, `${prefix}${key}.`),
	);
}

/** The values and tags a message takes, sorted. Throws when it doesn't parse. */
function takes(message: string): string[] {
	const names = new Set<string>();
	const walk = (elements: MessageFormatElement[]) => {
		for (const e of elements) {
			if (e.type === TYPE.literal || e.type === TYPE.pound) continue;
			names.add(e.type === TYPE.tag ? `<${e.value}>` : e.value);
			if (e.type === TYPE.tag) walk(e.children);
			if (e.type === TYPE.plural || e.type === TYPE.select)
				for (const option of Object.values(e.options)) walk(option.value);
		}
	};
	walk(parse(message));
	return [...names].sort();
}

/** Every way `translated` can't stand in for `english`, in words. */
export function mismatches(english: Catalogue, translated: Catalogue) {
	const theirs = new Map(flatten(translated));
	return flatten(english).flatMap(([key, message]) => {
		const text = theirs.get(key);
		if (!text?.trim()) return [`${key}: missing`];
		const [want, got] = [takes(message), takes(text)].map(String);
		return want === got ? [] : [`${key}: takes ${got}, not ${want}`];
	});
}

/**
 * French puts a no-break space before : ; ! ? » and % and after «, Spanish
 * before %, and others none at all. With an ordinary one, a line can start
 * with the punctuation alone.
 */
export const breakable = (catalogue: Catalogue) =>
	flatten(catalogue)
		.filter(([, text]) => / [:;!?»%]|« /.test(text))
		.map(([key]) => key);
