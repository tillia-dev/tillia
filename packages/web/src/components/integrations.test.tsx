/**
 * Available Integrations, for a vendor the install has or hasn't set up.
 * Setting Withings or Garmin up is for whoever runs the server; connecting
 * is the member's own step. Mixing them up is the bug: a Connect that can
 * only fail on an install without the vendor, or a docs link instead of
 * Connect where the member could just connect.
 */
import { describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { docsUrl } from "@/lib/docs";
import {
	AvailableIntegration,
	availableIntegrations,
	Integrations,
} from "./integrations";

const withings = {
	vendor: "withings",
	name: "Withings",
	description: "Smart scales",
} as const;
const garmin = {
	vendor: "garmin",
	name: "Garmin",
	description: "Watches",
} as const;

const whoop = {
	vendor: "whoop",
	name: "WHOOP",
	description: "Daily metrics and sleep. Also works with NOOP",
} as const;

const render = (
	props: (typeof withings | typeof garmin | typeof whoop) & {
		connected: boolean;
		configured: boolean | undefined;
	},
) =>
	renderToStaticMarkup(
		<QueryClientProvider client={new QueryClient()}>
			<AvailableIntegration {...props} />
		</QueryClientProvider>,
	);

const hasConnect = (html: string) => />Connect</.test(html);

describe("Withings", () => {
	test("not set up on this install: what it is and its docs, no Connect", () => {
		const html = render({ ...withings, connected: false, configured: false });
		expect(html).toContain(`href="${docsUrl("integrations/withings")}"`);
		expect(html).toContain('target="_blank"');
		expect(html).toContain("Set up Withings");
		// The reader may not run the server (OIDC mode has no owner).
		expect(html).toContain("Ask whoever runs this Tillia");
		expect(hasConnect(html)).toBe(false);
	});

	test("set up but not connected: Connect, and no setup notice", () => {
		const html = render({ ...withings, connected: false, configured: true });
		expect(hasConnect(html)).toBe(true);
		expect(html).not.toContain(docsUrl("integrations/withings"));
	});

	test("still loading what is set up: neither, so nothing flashes", () => {
		const html = render({
			...withings,
			connected: false,
			configured: undefined,
		});
		expect(hasConnect(html)).toBe(false);
		expect(html).not.toContain(docsUrl("integrations/withings"));
	});

	test("connected, then unset on the server: still shown as connected, no notice", () => {
		// Her data is there and Remove is in the card above; the notice is
		// for someone who could connect.
		const html = render({ ...withings, connected: true, configured: false });
		expect(html).not.toContain(docsUrl("integrations/withings"));
		expect(hasConnect(html)).toBe(false);
	});
});

describe("Garmin", () => {
	test("is labelled unofficial whether or not it is set up", () => {
		for (const configured of [true, false])
			expect(render({ ...garmin, connected: false, configured })).toContain(
				"Unofficial",
			);
	});

	test("not set up: links to its own docs page, no Connect", () => {
		const html = render({ ...garmin, connected: false, configured: false });
		expect(html).toContain(`href="${docsUrl("integrations/garmin")}"`);
		expect(hasConnect(html)).toBe(false);
	});
});

// WHOOP has nothing for whoever runs the server to set up, and no account
// to connect: the member uploads an export, again whenever they like.
describe("WHOOP", () => {
	test("offers an import at once, whatever the install has loaded, never a Connect", () => {
		for (const configured of [undefined, false, true]) {
			const html = render({ ...whoop, connected: false, configured });
			expect(html).toContain(">Import<");
			expect(hasConnect(html)).toBe(false);
			expect(html).not.toContain("isn't set up here");
		}
	});

	test("once imported, offers importing again rather than a check mark", () => {
		const html = render({ ...whoop, connected: true, configured: true });
		expect(html).toContain("Import again");
	});

	test("the listed card says NOOP's export works too", () => {
		expect(
			availableIntegrations.find((i) => i.vendor === "whoop")?.description,
		).toContain("NOOP");
	});
});

describe("Available Integrations", () => {
	test("offers only the vendors Tillia can connect", () => {
		// A vendor listed with nothing behind it (Oura, Apple Health and
		// Fitbit once were) promises a member data that never arrives.
		expect(availableIntegrations.map((i) => i.vendor).sort()).toEqual([
			"garmin",
			"whoop",
			"withings",
		]);
		const html = renderToStaticMarkup(
			<QueryClientProvider client={new QueryClient()}>
				<Integrations />
			</QueryClientProvider>,
		);
		expect(html).toContain("Withings");
		expect(html).toContain("Garmin");
		for (const name of ["Oura", "Apple Health", "Fitbit"])
			expect(html).not.toContain(name);
	});
});
