/**
 * The installed app opens offline, but no health data is stored on the
 * device, so offline pages can only wait. The banner is what tells the member
 * that waiting is expected, and it must not sit over the app when online.
 */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { OfflineBanner } from "./offline-banner";

describe("OfflineBanner", () => {
	test("offline, it announces that data waits for the network", () => {
		const html = renderToStaticMarkup(<OfflineBanner online={false} />);
		expect(html).toContain('role="status"');
		expect(html).toContain("You&#x27;re offline");
		expect(html).toContain("loads on reconnect");
	});

	test("online, it renders nothing", () => {
		expect(renderToStaticMarkup(<OfflineBanner online />)).toBe("");
	});
});
