import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { describeRoute, validator } from "hono-openapi";
import { z } from "zod";
import { ntfyUrl } from "../config";
import { db } from "../db";
import * as schema from "../db/schema";
import { sendNtfy } from "../lib/ntfy";
import { decrypt, encrypt } from "../utils/crypto";

// Where the caller's sync alerts go. The topic is a secret (whoever knows it
// reads the messages): it goes in, and never comes back out.
const app = new Hono();

const NO_SERVER = "This Tillia has no notification server set up";

async function topicOf(userId: string) {
	const [user] = await db
		.select({ topic: schema.users.ntfyTopic })
		.from(schema.users)
		.where(eq(schema.users.id, userId));
	return user?.topic ?? null;
}

const setTopic = (userId: string, topic: string | null) =>
	db
		.update(schema.users)
		.set({ ntfyTopic: topic })
		.where(eq(schema.users.id, userId));

export default app
	.get(
		"/",
		describeRoute({
			tags: ["Notifications"],
			summary: "Notification settings",
			responses: {
				200: {
					description:
						"The ntfy server (null when notifications are off) and whether a topic is set",
				},
			},
		}),
		async (c) =>
			c.json({
				server: ntfyUrl ?? null,
				topicSet: Boolean(await topicOf(c.var.user.id)),
			}),
	)
	.put(
		"/ntfy",
		describeRoute({
			tags: ["Notifications"],
			summary: "Set my ntfy topic",
			responses: {
				200: { description: "Saved" },
				400: { description: "Not a valid ntfy topic" },
				409: { description: "No notification server is set up" },
			},
		}),
		validator(
			"json",
			z.object({
				topic: z
					.string()
					.trim()
					.regex(/^[-_A-Za-z0-9]{1,64}$/)
					.describe("1 to 64 letters, digits, - or _"),
			}),
			// The default answer echoes the input, and the topic is a secret.
			(result, c) =>
				result.success
					? undefined
					: c.json(
							{ error: "A topic is 1 to 64 letters, digits, - or _" },
							400,
						),
		),
		async (c) => {
			if (!ntfyUrl) return c.json({ error: NO_SERVER }, 409);
			await setTopic(c.var.user.id, encrypt(c.req.valid("json").topic));
			return c.json({ topicSet: true });
		},
	)
	.delete(
		"/ntfy",
		describeRoute({
			tags: ["Notifications"],
			summary: "Remove my ntfy topic",
			responses: { 200: { description: "Removed" } },
		}),
		async (c) => {
			await setTopic(c.var.user.id, null);
			return c.json({ topicSet: false });
		},
	)
	.post(
		"/ntfy/test",
		describeRoute({
			tags: ["Notifications"],
			summary: "Send me a test notification",
			responses: {
				200: { description: "Sent" },
				409: { description: "No notification server, or no topic set" },
				502: { description: "The ntfy server didn't take it" },
			},
		}),
		async (c) => {
			if (!ntfyUrl) return c.json({ error: NO_SERVER }, 409);
			const topic = await topicOf(c.var.user.id);
			if (!topic) return c.json({ error: "Set a topic first" }, 409);
			const sent = await sendNtfy(decrypt(topic), {
				title: "Test notification",
				message: "Tillia can reach you here.",
			});
			return sent.isErr()
				? c.json({ error: sent.error }, 502)
				: c.json({ sent: true });
		},
	);
