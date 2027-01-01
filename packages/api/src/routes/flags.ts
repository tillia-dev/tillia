import { Hono } from "hono";
import { describeRoute, validator } from "hono-openapi";
import { z } from "zod";
import { translatorOf } from "../i18n";
import { loadFlags } from "../lib/flags-store";

const date = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/)
	.refine((d) => !Number.isNaN(Date.parse(d)), "not a date");

/**
 * The member's active early-warning flags (illness, strain), each against
 * their own baseline. `today` is the caller's own date, as for /cycle.
 */
export default new Hono().get(
	"/",
	describeRoute({ tags: ["Flags"], summary: "List flags" }),
	validator("query", z.object({ today: date.optional() })),
	async (c) => {
		const today =
			c.req.valid("query").today ?? new Date().toISOString().slice(0, 10);
		return c.json({
			flags: await loadFlags(c.var.user.id, today, translatorOf(c)),
		});
	},
);
