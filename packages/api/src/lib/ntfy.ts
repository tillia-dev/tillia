import { err, ok } from "neverthrow";
import { ntfyUrl } from "../config";
import { StoredMessage } from "../i18n";

/**
 * Publishes to a topic on the configured ntfy server, as JSON to its root:
 * the topic stays out of URLs, and so out of access logs. The error is safe
 * to show and log: never the topic, never the server's own words.
 */
export async function sendNtfy(
	topic: string,
	message: { title: string; message: string; click?: string },
) {
	if (!ntfyUrl) return err(new StoredMessage("notifications.notConfigured"));
	try {
		const res = await fetch(ntfyUrl, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ topic, ...message }),
			// A redirect would take the topic somewhere nobody configured.
			redirect: "error",
			signal: AbortSignal.timeout(10_000),
		});
		return res.ok
			? ok()
			: err(
					new StoredMessage("notifications.answered", { status: res.status }),
				);
	} catch {
		return err(new StoredMessage("notifications.unreachable"));
	}
}
