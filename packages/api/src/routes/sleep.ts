import { and, asc, desc, eq, gt, lt } from "drizzle-orm";
import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { db } from "../db";
import * as schema from "../db/schema";
import { translatorOf } from "../i18n";

const app = new Hono();

/**
 * One night's sleep, `latest` or by its date (the day woken up), with the
 * dates of the nights either side so the page can step through them.
 */
export default app
	/** Every recorded night's date, oldest first: the Sleep page's strip. */
	.get(
		"/",
		describeRoute({ tags: ["Sleep"], summary: "Get the latest night" }),
		async (c) => {
			const rows = await db
				.select({ date: schema.sleepNights.date })
				.from(schema.sleepNights)
				.where(eq(schema.sleepNights.userId, c.var.user.id))
				.orderBy(asc(schema.sleepNights.date));
			return c.json({ dates: rows.map((r) => r.date) });
		},
	)
	.get(
		"/:date",
		describeRoute({ tags: ["Sleep"], summary: "Get a night by date" }),
		async (c) => {
			const userId = c.var.user.id;
			const date = c.req.param("date");
			const nights = schema.sleepNights;
			const mine = eq(nights.userId, userId);

			const [night] = await db
				.select()
				.from(nights)
				.where(date === "latest" ? mine : and(mine, eq(nights.date, date)))
				.orderBy(desc(nights.date))
				.limit(1);
			if (!night)
				return c.json({ error: translatorOf(c)("sleep.noNight") }, 404);

			const [previous] = await db
				.select({ date: nights.date })
				.from(nights)
				.where(and(mine, lt(nights.date, night.date)))
				.orderBy(desc(nights.date))
				.limit(1);
			const [next] = await db
				.select({ date: nights.date })
				.from(nights)
				.where(and(mine, gt(nights.date, night.date)))
				.orderBy(asc(nights.date))
				.limit(1);

			return c.json({
				date: night.date,
				start: night.startGmt.getTime(),
				end: night.endGmt.getTime(),
				localOffsetMs: night.localOffsetMs,
				score: night.score,
				quality: night.quality,
				stages: night.stages,
				totals: night.totals,
				heartRate: night.heartRate ?? [],
				previous: previous?.date ?? null,
				next: next?.date ?? null,
			});
		},
	);
