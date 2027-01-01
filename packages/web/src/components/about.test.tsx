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
	over: { version?: string; updateCheck?: boolean; newVersion?: string } = {},
) {
	const client = new QueryClient();
	client.setQueryData<unknown>(instanceOptions.queryKey, {
		version: "0.6.0",
		updateCheck: true,
		newVersion: null,
		...over,
	});
	return renderToStaticMarkup(
		<QueryClientProvider client={client}>
			<About />
		</QueryClientProvider>,
	);
}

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
	});

	// The last check may have failed: only a newer version is ever known.
	test("never claims to be up to date", () => {
		expect(render().toLowerCase()).not.toContain("up to date");
	});
});
