/**
 * Feedback goes to a public issue, from an app full of health records, at an
 * address people may want to keep to themselves. These pin what a link gives
 * away, and that the page doesn't claim to be up to date when it can't know.
 */
import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { instanceOptions } from "@/api/instance.query";
import { sessionOptions } from "@/api/session.query";
import { usageReportOptions } from "@/api/usage.query";
import { bugReportUrl, ideaUrl } from "@/lib/feedback";
import { About } from "./about";

const template = (url: string) =>
	Bun.file(
		join(
			import.meta.dir,
			"../../../../.github/ISSUE_TEMPLATE",
			new URL(url).searchParams.get("template") ?? "",
		),
	);

function render(
	over: {
		version?: string;
		updateCheck?: boolean;
		doNotTrack?: boolean;
		newVersion?: string;
	} = {},
) {
	const client = new QueryClient();
	client.setQueryData<unknown>(instanceOptions.queryKey, {
		version: "0.6.0",
		updateCheck: true,
		newVersion: null,
		...over,
	});
	return markup(client);
}

const markup = (client: QueryClient) =>
	renderToStaticMarkup(
		<QueryClientProvider client={client}>
			<About />
		</QueryClientProvider>,
	);

describe("the feedback links", () => {
	test("give away the version and nothing else", () => {
		expect([...new URL(bugReportUrl("0.6.0")).searchParams]).toEqual([
			["template", "bug_report.yml"],
			["version", "0.6.0"],
		]);
		expect([...new URL(ideaUrl).searchParams.keys()]).toEqual(["template"]);
	});

	// GitHub ignores a name it doesn't know, so a renamed file or field would
	// break the links without an error anywhere.
	test("name forms and a field that exist, each saying the issue is public", async () => {
		const bug = await template(bugReportUrl("0.6.0")).text();
		expect(bug).toContain("id: version");
		for (const form of [bug, await template(ideaUrl).text()])
			expect(form).toContain("This issue is public");
	});

	test("don't tell GitHub where this server is, and warn before leaving", () => {
		const html = render({ newVersion: "0.7.0" });
		const links = html.match(/<a [^>]*>/g) ?? [];
		expect(links.length).toBeGreaterThanOrEqual(4);
		for (const link of links) expect(link).toContain('rel="noreferrer"');
		expect(html).toContain("Leave out health data");
	});
});

describe("updates", () => {
	test("a newer release links to what changed", () => {
		const html = render({ newVersion: "0.7.0" });
		expect(html).toContain("0.7.0 is available");
		expect(html).toContain("/releases/tag/v0.7.0");
	});

	test("says what the check sends while it's on, and when it's off", () => {
		const on = render();
		expect(on).toContain("sends tillia.dev its version number");
		expect(on).toContain("Those requests are counted");
		const off = render({ updateCheck: false });
		expect(off).toContain("Check is off");
		expect(off).not.toContain("tillia.dev its version");
		// Still asked, but without the version that would count it.
		const uncounted = render({ doNotTrack: true });
		expect(uncounted).not.toContain("Those requests are counted");
		expect(uncounted).toContain("asks tillia.dev for the latest version");
	});

	// The last check may have failed: only a newer version is ever known.
	test("never claims to be up to date", () => {
		expect(render().toLowerCase()).not.toContain("up to date");
	});
});

describe("the usage report", () => {
	const page = (
		owner: boolean,
		over: { on?: boolean | null; doNotTrack?: boolean } = {},
	) => {
		const client = new QueryClient();
		client.setQueryData<unknown>(sessionOptions.queryKey, {
			status: "signed-in",
			user: { id: "1", email: "a@x.test", name: "Ada", owner },
		});
		client.setQueryData<unknown>(usageReportOptions.queryKey, {
			on: null,
			doNotTrack: false,
			report: { members: "2-5" },
			...over,
		});
		return markup(client);
	};
	const button = (html: string) =>
		html.match(/<[^>]*role="switch"[^>]*>/)?.[0] ?? "";

	test("is off until the owner has answered, and they can read it first", () => {
		const html = page(true);
		expect(button(html)).toContain('aria-checked="false"');
		expect(html).toContain("2-5");
		expect(button(page(true, { on: true }))).toContain('aria-checked="true"');
	});

	test("can't be turned on against TILLIA_DO_NOT_TRACK", () => {
		const html = page(true, { on: false, doNotTrack: true });
		expect(button(html)).toMatch(/aria-disabled="true"|disabled/);
		expect(html).toContain("TILLIA_DO_NOT_TRACK");
	});

	// Also with the owner's answer still cached in a tab they share.
	test("isn't shown to another member", () => {
		expect(button(page(false))).toBe("");
	});
});
