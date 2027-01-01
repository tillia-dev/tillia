import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { describeRoute, validator } from "hono-openapi";
import { z } from "zod";
import { db } from "../db";
import * as schema from "../db/schema";
import { type Locale, locales } from "../i18n/locales";
import { hashApiKey } from "../lib/api-key";
import { requireUser } from "../lib/auth";
import { featureFlagKeys } from "../lib/feature-flags";
import { enabledFlags, setFlag } from "../lib/feature-flags-store";
import { generateApiKey } from "../utils/id";

const app = new Hono();

// /auth/me says who is signed in; this adds the profile.
export default app
	.use(requireUser)
	.get(
		"/",
		describeRoute({ tags: ["Me"], summary: "Get my profile" }),
		async (c) => {
			const [user] = await db
				.select({
					id: schema.users.id,
					email: schema.users.email,
					name: schema.users.name,
					sex: schema.users.sex,
					birthDate: schema.users.birthDate,
					locale: schema.users.locale,
					onboardedAt: schema.users.onboardedAt,
					createdAt: schema.users.createdAt,
				})
				.from(schema.users)
				.where(eq(schema.users.id, c.var.user.id));

			if (!user) throw new HTTPException(404);
			return c.json({
				...user,
				// The experimental features they have on.
				featureFlags: await enabledFlags(c.var.user.id),
			});
		},
	)
	// Name, sex, birth date and language, each optional: null clears sex or birth date.
	// `onboarded: true` marks first-run onboarding finished (or skipped).
	.patch(
		"/",
		describeRoute({ tags: ["Me"], summary: "Update my profile" }),
		async (c) => {
			const body = (await c.req.json().catch(() => null)) as {
				name?: unknown;
				sex?: unknown;
				birthDate?: unknown;
				locale?: unknown;
				onboarded?: unknown;
			} | null;
			if (!body) return c.json({ error: "Expected a JSON body" }, 400);
			const set: {
				name?: string;
				sex?: "male" | "female" | null;
				birthDate?: string | null;
				locale?: Locale;
				onboardedAt?: Date;
			} = {};
			if ("name" in body) {
				const name = typeof body.name === "string" ? body.name.trim() : "";
				if (!name || name.length > 120)
					return c.json({ error: "name is 1 to 120 characters" }, 400);
				set.name = name;
			}
			if ("locale" in body) {
				const locale = locales.find((l) => l === body.locale);
				if (!locale)
					return c.json({ error: `locale is ${locales.join(" or ")}` }, 400);
				set.locale = locale;
			}
			if ("onboarded" in body) {
				if (body.onboarded !== true)
					return c.json({ error: "onboarded is true" }, 400);
				set.onboardedAt = new Date();
			}
			if ("sex" in body) {
				if (body.sex !== null && body.sex !== "male" && body.sex !== "female")
					return c.json({ error: "sex is male, female or null" }, 400);
				set.sex = body.sex;
			}
			if ("birthDate" in body) {
				const date = body.birthDate;
				const valid =
					date === null ||
					(typeof date === "string" &&
						/^\d{4}-\d{2}-\d{2}$/.test(date) &&
						!Number.isNaN(Date.parse(date)) &&
						Date.parse(date) < Date.now());
				if (!valid)
					return c.json(
						{ error: "birthDate is a past YYYY-MM-DD or null" },
						400,
					);
				set.birthDate = date as string | null;
			}
			if (Object.keys(set).length > 0)
				await db
					.update(schema.users)
					.set(set)
					.where(eq(schema.users.id, c.var.user.id));
			return c.json({ ok: true });
		},
	)
	// One experimental feature on or off, for the caller alone.
	.put(
		"/feature-flags/:flag",
		describeRoute({
			tags: ["Me"],
			summary: "Turn an experimental feature on or off",
			responses: {
				200: { description: "Saved" },
				400: { description: "Not a feature flag, or not true or false" },
			},
		}),
		validator("param", z.object({ flag: z.enum(featureFlagKeys) })),
		validator("json", z.object({ enabled: z.boolean() })),
		async (c) => {
			await setFlag(
				c.var.user.id,
				c.req.valid("param").flag,
				c.req.valid("json").enabled,
			);
			return c.json({ ok: true });
		},
	)
	// Weight (kg) and height (cm) as the member types them, each optional:
	// observations from the member's `manual` integration, made on first use,
	// dated now. Height is stored in metres, as Withings reports it.
	.post(
		"/body",
		describeRoute({ tags: ["Me"], summary: "Log weight and height" }),
		async (c) => {
			const body = (await c.req.json().catch(() => null)) as {
				weightKg?: unknown;
				heightCm?: unknown;
			} | null;
			if (!body) return c.json({ error: "Expected a JSON body" }, 400);
			const inRange = (v: unknown, lo: number, hi: number) =>
				v === undefined ||
				(typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi);
			if (!inRange(body.weightKg, 20, 400))
				return c.json({ error: "weightKg is between 20 and 400" }, 400);
			if (!inRange(body.heightCm, 50, 250))
				return c.json({ error: "heightCm is between 50 and 250" }, 400);
			const userId = c.var.user.id;
			const observedAt = new Date();
			const rows = [
				typeof body.weightKg === "number" && {
					type: "weight" as const,
					label: "Weight (kg)",
					unit: "kg",
					value: body.weightKg,
				},
				typeof body.heightCm === "number" && {
					type: "height" as const,
					label: "Height (meter)",
					unit: "m",
					value: body.heightCm / 100,
				},
			].filter((r) => r !== false);
			if (rows.length === 0) return c.json({ ok: true });
			db.transaction((tx) => {
				const mine = and(
					eq(schema.integrations.userId, userId),
					eq(schema.integrations.vendor, "manual"),
				);
				const integration =
					tx.select().from(schema.integrations).where(mine).get() ??
					tx
						.insert(schema.integrations)
						.values({ vendor: "manual", userId })
						.returning()
						.get();
				for (const row of rows)
					tx.insert(schema.observations)
						.values({
							...row,
							source: "manual",
							observedAt,
							userId,
							integrationId: integration.id,
						})
						.run();
			});
			return c.json({ ok: true }, 201);
		},
	)
	// A new personal API key (`tillia_sk_…`), the Bearer token of the import
	// shortcut and /api/cron/:vendor. Only its hash is stored (lib/api-key.ts),
	// so this answer is the one time the key is seen; the previous key stops
	// working.
	.post(
		"/api-key",
		describeRoute({ tags: ["Me"], summary: "Make a new personal key" }),
		async (c) => {
			const apiKey = generateApiKey();
			const [user] = await db
				.update(schema.users)
				.set({ apiKeyHash: hashApiKey(apiKey) })
				.where(eq(schema.users.id, c.var.user.id))
				.returning({ id: schema.users.id });

			if (!user) throw new HTTPException(404);
			c.header("Cache-Control", "no-store");
			return c.json({ apiKey });
		},
	);
