import { zValidator } from "@hono/zod-validator";
import dayjs from "dayjs";
import { and, eq, sql } from "drizzle-orm";
import { Hono, type MiddlewareHandler } from "hono";
import { z } from "zod";
import { type AuthEnv, requireUser } from "../auth";
import { userById } from "../auth/session";
import { db } from "../db";
import * as schema from "../db/schema";
import { userForApiKey } from "../lib/api-key";
import { garminTypes } from "../lib/garmin/constants";
import { whoopTypes } from "../lib/whoop/constants";
import {
	readWhoopExport,
	type WhoopExport,
	WhoopExportError,
} from "../lib/whoop/export";

/** As documents: an export of years of daily rows zips to well under 1 MB. */
const MAX_EXPORT_BYTES = 10 * 1024 * 1024;

/**
 * The signed-in member, or the one whose personal key this is: an upload
 * can come from a script (curl, a scheduled job) as well as the web app.
 */
const memberOrPersonalKey: MiddlewareHandler<AuthEnv> = async (c, next) => {
	const [scheme, token] = c.req.header("authorization")?.split(" ") ?? [];
	if (scheme?.toLowerCase() === "bearer" && token) {
		const owner = await userForApiKey(token);
		const user = owner && (await userById(owner.id));
		if (user) {
			c.set("user", user);
			return next();
		}
	}
	return requireUser(c, next);
};

const labels = { ...garminTypes, ...whoopTypes };

/**
 * Everything read off the export, for `userId`, in one transaction: an
 * upload is stored whole or not at all. The member's `whoop` integration is
 * made on their first import. A night a Garmin sync already stored keeps
 * Garmin's copy, which has the timeline WHOOP's lacks.
 */
function store(userId: string, data: WhoopExport) {
	return db.transaction((tx) => {
		const mine = and(
			eq(schema.integrations.userId, userId),
			eq(schema.integrations.vendor, "whoop"),
		);
		const integration =
			tx.select().from(schema.integrations).where(mine).get() ??
			tx
				.insert(schema.integrations)
				.values({ vendor: "whoop", userId })
				.returning()
				.get();

		for (const r of data.readings) {
			const { name, unit } = labels[r.type];
			tx.insert(schema.observations)
				.values({
					source: "whoop",
					type: r.type,
					label: name,
					unit,
					value: r.value,
					// Local midnight of the day, as Garmin's days are stored.
					observedAt: dayjs(r.date).toDate(),
					userId,
					integrationId: integration.id,
				})
				.onConflictDoUpdate({
					target: [
						schema.observations.userId,
						schema.observations.observedAt,
						schema.observations.type,
						schema.observations.source,
					],
					set: { value: sql`excluded.value` },
				})
				.run();
		}

		let nights = 0;
		let keptGarmin = 0;
		for (const night of data.nights) {
			const row = {
				...night,
				score: null,
				quality: null,
				stages: [],
				heartRate: null,
				userId,
				integrationId: integration.id,
			};
			const written = tx
				.insert(schema.sleepNights)
				.values(row)
				.onConflictDoUpdate({
					target: [schema.sleepNights.userId, schema.sleepNights.date],
					set: { ...row, fetchedAt: new Date() },
					setWhere: eq(schema.sleepNights.integrationId, integration.id),
				})
				.returning({ id: schema.sleepNights.id })
				.all();
			if (written.length) nights++;
			else keptGarmin++;
		}
		return { nights, keptGarmin };
	});
}

const upload = z.object({
	file: z.instanceof(File, { message: "Send the export's zip as `file`" }),
});

export default new Hono<AuthEnv>()
	/**
	 * Multipart `file`: the zip of WHOOP's "Export my data", or NOOP's
	 * WHOOP-format export, up to 10 MB. Daily metrics and main sleeps; again
	 * with the same or a later export updates the days, never duplicates.
	 */
	.post(
		"/whoop",
		memberOrPersonalKey,
		zValidator("form", upload, (result, c) =>
			result.success
				? undefined
				: c.json(
						{ error: result.error.issues.map((i) => i.message).join("; ") },
						400,
					),
		),
		async (c) => {
			const { file } = c.req.valid("form");
			if (file.size > MAX_EXPORT_BYTES)
				return c.json({ error: "The file is over 10 MB" }, 413);

			let data: WhoopExport;
			try {
				data = readWhoopExport(new Uint8Array(await file.arrayBuffer()));
			} catch (e) {
				if (e instanceof WhoopExportError)
					return c.json({ error: e.message }, 400);
				throw e;
			}
			if (!data.readings.length && !data.nights.length)
				return c.json(
					{ error: "The export has no scored days or sleeps to import" },
					422,
				);

			const { nights, keptGarmin } = store(c.var.user.id, data);
			const skipped = { ...data.skipped };
			if (keptGarmin) skipped["night already stored from Garmin"] = keptGarmin;
			const days = [
				...new Set([
					...data.readings.map((r) => r.date),
					...data.nights.map((n) => n.date),
				]),
			].sort();

			return c.json({
				writer: data.writer,
				days: days.length,
				from: days[0] ?? null,
				to: days.at(-1) ?? null,
				readings: data.readings.length,
				sleeps: nights,
				skipped: Object.entries(skipped).map(([reason, count]) => ({
					reason,
					count,
				})),
			});
		},
	);
