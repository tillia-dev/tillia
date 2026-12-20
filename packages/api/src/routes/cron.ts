import dayjs from "dayjs";
import { and, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db";
import * as schema from "../db/schema";
import { userForApiKey } from "../lib/api-key";
import { requireUser } from "../lib/auth";
import { syncIntegration } from "../lib/sync";

const app = new Hono();

export default app
	// The web app's Sync: the caller's own integrations, in-process (the key
	// is only a hash here, so there's none to call /:vendor with).
	.post("/sync", requireUser, async (c) => {
		const userId = c.var.user.id;
		const from = dayjs().subtract(1, "week").toDate();

		const results: {
			source: string;
			status: string;
			imported?: number | undefined;
			error?: string | undefined;
		}[] = [];

		for (const vendor of ["withings", "garmin"] as const) {
			try {
				const [integration] = await db
					.select()
					.from(schema.integrations)
					.where(
						and(
							eq(schema.integrations.vendor, vendor),
							eq(schema.integrations.userId, userId),
						),
					)
					.limit(1);
				const result = integration
					? await syncIntegration(integration, from)
					: { error: "Integration not found" };
				results.push({
					source: vendor,
					status: result.error ? "error" : "success",
					imported: result.imported,
					error: result.error,
				});
			} catch (e) {
				results.push({ source: vendor, status: "error", error: String(e) });
			}
		}

		return c.json({ results });
	})
	.post("/:vendor", async (c) => {
		const authorization = c.req.header("Authorization");
		const vendor = c.req.param("vendor");
		const startDate = c.req.query("startDate");

		if (!authorization?.startsWith("Bearer ")) {
			return c.json({ error: "Unauthorized" }, 401);
		}

		const token = authorization.split(" ")[1];

		if (!token) {
			return c.json({ error: "Invalid token" }, 401);
		}

		const user = await userForApiKey(token);

		// An unknown key is a failed authentication, as without one.
		if (!user) {
			return c.json({ error: "User not found" }, 401);
		}

		const [integration] = await db
			.select()
			.from(schema.integrations)
			.where(
				and(
					// vendor is a URL segment; an unknown one matches no integration.
					sql`${schema.integrations.vendor} = ${vendor}`,
					eq(schema.integrations.userId, user.id),
				),
			)
			.limit(1);

		if (!integration) {
			return c.json({ error: "Integration not found" }, 404);
		}

		const result = await syncIntegration(
			integration,
			startDate
				? dayjs(startDate).toDate()
				: dayjs().subtract(1, "week").toDate(),
			startDate,
		);
		return c.json(result, result.error ? 500 : 200);
	});
