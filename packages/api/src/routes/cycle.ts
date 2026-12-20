import { Hono } from "hono";
import { describeRoute, validator } from "hono-openapi";
import { z } from "zod";
import { analyse, flows, lhResults, mucusKinds } from "../lib/cycle";
import { cycleFeatures, deleteDay, listDays, logDay } from "../lib/cycle-store";

const date = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/)
	.refine((d) => !Number.isNaN(Date.parse(d)), "not a date");

/** A day's fields; null clears one, a missing key leaves it as it is. */
export const cycleDayInput = z
	.object({
		temperatureC: z.number().min(34).max(42).nullable(),
		flow: z.enum(flows).nullable(),
		mucus: z.enum(mucusKinds).nullable(),
		lhTest: z.enum(lhResults).nullable(),
		notes: z.string().max(1000).nullable(),
	})
	.partial();

const app = new Hono();

/**
 * The member's cycle: every logged day, and the cycles and predictions
 * computed from them. `today` is the caller's own date (the server's
 * timezone may not be theirs); it only sets the current cycle's day number.
 */
export default app
	.get(
		"/",
		describeRoute({ tags: ["Cycle"], summary: "Get the cycle overview" }),
		validator("query", z.object({ today: date.optional() })),
		async (c) => {
			const today =
				c.req.valid("query").today ?? new Date().toISOString().slice(0, 10);
			const days = await listDays(c.var.user.id);
			const features = await cycleFeatures(c.var.user.id, days, today);
			return c.json({ days, ...analyse(days, today, features) });
		},
	)
	.put(
		"/:date",
		describeRoute({ tags: ["Cycle"], summary: "Log a cycle day" }),
		validator("param", z.object({ date })),
		validator("json", cycleDayInput),
		async (c) => {
			const day = await logDay(
				c.var.user.id,
				c.req.valid("param").date,
				c.req.valid("json"),
			);
			return c.json({ day });
		},
	)
	.delete(
		"/:date",
		describeRoute({ tags: ["Cycle"], summary: "Delete a cycle day" }),
		validator("param", z.object({ date })),
		async (c) => {
			const deleted = await deleteDay(c.var.user.id, c.req.valid("param").date);
			return c.json({ deleted });
		},
	);
