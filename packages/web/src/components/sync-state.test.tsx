/**
 * A sync that stops leaves old numbers looking current. These pin where the
 * member is told, that only a real failure is called one, and that the alert
 * settings never give the secret topic back.
 */
import { describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterContextProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { UseIntegrationsReturn } from "@/api/integrations.query";
import { docsUrl } from "@/lib/docs";
import { IntegrationDetail, Integrations } from "./integrations";
import { SyncAlerts } from "./sync-alerts";
import { SyncNotice } from "./sync-notice";
import { SyncFailureAlert } from "./sync-state";

type Integration = UseIntegrationsReturn[number];
type Sync = NonNullable<Integration["sync"]>;

const WHEN = "2020-12-20T10:00:00.000Z";

const ok: Sync = {
	status: "ok",
	lastAttemptAt: WHEN,
	failingSince: null,
	error: null,
};
const failing = (kind: "reconnect" | "temporary"): Sync => ({
	status: "failing",
	lastAttemptAt: WHEN,
	failingSince: WHEN,
	error: { kind, message: "What the server says." },
});

const source = (
	sync: Sync | null,
	over: Partial<Integration> = {},
): Integration => ({
	id: "1",
	vendor: "garmin",
	expiresAt: null,
	createdAt: WHEN,
	lastSyncedAt: WHEN,
	lastDataAt: WHEN,
	import: null,
	sync,
	...over,
});

function render(
	ui: ReactNode,
	data: { integrations?: Integration[]; notifications?: object } = {},
	path = "/home",
) {
	const client = new QueryClient();
	if (data.integrations)
		client.setQueryData(["integrations"], data.integrations);
	if (data.notifications)
		client.setQueryData(["notifications"], data.notifications);
	const router = createRouter({
		routeTree: createRootRoute(),
		history: createMemoryHistory({ initialEntries: [path] }),
	});
	return renderToStaticMarkup(
		<QueryClientProvider client={client}>
			<RouterContextProvider router={router}>{ui}</RouterContextProvider>
		</QueryClientProvider>,
	);
}

describe("the notice above the app", () => {
	test("reconnect says data has stopped, because only the member can fix it", () => {
		const html = render(<SyncNotice />, {
			integrations: [source(failing("reconnect"))],
		});
		expect(html).toContain('role="status"');
		expect(html).toContain("Garmin needs reconnecting");
		expect(html).toContain("No new data since 20 Dec 2020");
		expect(html).toContain('href="/settings/integrations/garmin"');
	});

	test("temporary asks for nothing, because Tillia retries by itself", () => {
		const html = render(<SyncNotice />, {
			integrations: [
				source(failing("temporary")),
				source(failing("reconnect"), { id: "2", vendor: "withings" }),
			],
		});
		expect(html).toContain("Garmin sync is failing");
		expect(html).toContain("Tillia keeps trying");
		expect(html).toContain("Withings needs reconnecting");
		expect(html.match(/role="status"/g)).toHaveLength(1);
	});

	test("says nothing when nothing is broken, so it never cries wolf", () => {
		const integrations = [
			source(ok),
			source({ ...ok, status: "pending", lastAttemptAt: null }),
			source(null, { vendor: "whoop" }),
		];
		expect(render(<SyncNotice />, { integrations })).toBe("");
		expect(render(<SyncNotice />)).toBe("");
	});

	test("stays out of Settings, which already shows the state", () => {
		const integrations = [source(failing("reconnect"))];
		expect(
			render(<SyncNotice />, { integrations }, "/settings/integrations"),
		).toBe("");
	});
});

describe("a source in Settings", () => {
	test("a failing row says so in words with an icon, not colour alone", () => {
		for (const [kind, words] of [
			["reconnect", "Needs reconnecting"],
			["temporary", "Sync failing"],
		] as const) {
			const html = render(<Integrations />, {
				integrations: [source(failing(kind))],
			});
			expect(html).toContain(`${words} · last synced 20 Dec 2020`);
			expect(html).toContain('aria-hidden="true"');
		}
	});

	test("never synced is not called a failure", () => {
		const html = render(<Integrations />, {
			integrations: [
				source(
					{ ...ok, status: "pending", lastAttemptAt: null },
					{ lastSyncedAt: null, lastDataAt: null },
				),
			],
		});
		expect(html).toContain("Not synced yet");
		expect(html).not.toContain("failing");
	});

	test("a history import ahead of the first sync isn't called nothing", () => {
		const html = render(<Integrations />, {
			integrations: [
				source(
					{ ...ok, status: "pending", lastAttemptAt: null },
					{ lastSyncedAt: null },
				),
			],
		});
		expect(html).toContain("Last new data 20 Dec 2020");
	});

	test("an hourly sync shows its time today, or it would look a day old", () => {
		const html = render(<Integrations />, {
			integrations: [source(ok, { lastSyncedAt: new Date().toISOString() })],
		});
		expect(html).toMatch(/Last synced today, \d\d:\d\d/);
	});

	test("its page explains the failure and since when, with room for the fix", () => {
		const html = render(<IntegrationDetail vendor="garmin" />, {
			integrations: [source(failing("reconnect"))],
		});
		expect(html).toContain("Garmin needs reconnecting");
		expect(html).toContain("What the server says.");
		expect(html).toContain("Failing since 20 Dec 2020");
		expect(html).toContain("Last new data");
		expect(
			render(
				<SyncFailureAlert
					name="Garmin"
					integration={source(failing("reconnect"))}
					action={<button type="button">Fix it</button>}
				/>,
			),
		).toContain("Fix it");
	});

	test("a healthy source's page raises no alert", () => {
		const html = render(<IntegrationDetail vendor="garmin" />, {
			integrations: [source(ok)],
		});
		expect(html).not.toContain('role="alert"');
	});
});

describe("Sync alerts", () => {
	const server = "https://ntfy.example";

	test("a saved topic is never shown, since whoever reads it gets the messages", () => {
		const html = render(<SyncAlerts />, {
			notifications: { server, topicSet: true },
		});
		expect(html).toContain("Topic saved");
		expect(html).toContain("Send test notification");
		expect(html).not.toContain("<input");
	});

	test("the topic field is not autofilled or remembered by the browser", () => {
		const html = render(<SyncAlerts />, {
			notifications: { server, topicSet: false },
		});
		expect(html).toContain(server);
		expect(html).toMatch(/<input[^>]*autoComplete="off"/i);
	});

	test("no server: no form that could only fail, and a way to set one up", () => {
		const html = render(<SyncAlerts />, {
			notifications: { server: null, topicSet: false },
		});
		expect(html).not.toContain("<input");
		expect(html).toContain(`href="${docsUrl("notifications")}"`);
		expect(html).toContain("Ask whoever runs this Tillia");
	});
});
