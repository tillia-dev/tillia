import dayjs from "dayjs";
import { and, eq, sql } from "drizzle-orm";
import { err, ok } from "neverthrow";
import { z } from "zod";
import { withingsApiUrl, withingsRedirectUri } from "../../config";
import { db } from "../../db";
import * as schema from "../../db/schema";
import { decrypt, encrypt } from "../../utils/crypto";
import { fetcher } from "../../utils/fetcher";
import { measurementsMapping } from "./constants";
import { errorSchema, measureSchema, oauthSchema } from "./types";

/** The message only: an error object can carry the request it came from. */
const logFailure = (action: string, error: Error | null) =>
	console.log(
		`Withings ${action} failed: ${error ? error.message : "Withings refused it"}`,
	);

export class WithingsClient {
	private readonly baseUrl = withingsApiUrl;
	private readonly clientId: string;
	private readonly clientSecret: string;

	constructor() {
		if (!Bun.env.WITHINGS_CLIENT_ID) {
			throw new Error("WITHINGS_CLIENT_ID is required");
		} else if (!Bun.env.WITHINGS_CLIENT_SECRET) {
			throw new Error("WITHINGS_CLIENT_SECRET is required");
		}

		this.clientId = Bun.env.WITHINGS_CLIENT_ID;
		this.clientSecret = Bun.env.WITHINGS_CLIENT_SECRET;
	}

	/**
	 * Withings' token endpoint. Everything goes in the form body: a URL ends
	 * up in logs (theirs, a proxy's, and in a failed fetch's error).
	 */
	private async requestToken(action: string, params: Record<string, string>) {
		const { data, error } = await fetcher(
			`${this.baseUrl}/v2/oauth2`,
			z.discriminatedUnion("status", [errorSchema, oauthSchema]),
			{
				method: "POST",
				body: new URLSearchParams({
					action: "requesttoken",
					client_id: this.clientId,
					client_secret: this.clientSecret,
					...params,
				}),
			},
		);

		if (error || data.status === 1) {
			logFailure(action, error);
			return { success: false, data: null } as const;
		}

		return { success: true, data: data.body } as const;
	}

	getAuthorizationCode(code: string) {
		return this.requestToken("code exchange", {
			grant_type: "authorization_code",
			code,
			redirect_uri: withingsRedirectUri,
		});
	}

	refreshAccessToken(refreshToken: string) {
		return this.requestToken("token refresh", {
			grant_type: "refresh_token",
			refresh_token: refreshToken,
		});
	}

	/**
	 * The measurement groups between `from` and `to` (default: now), every
	 * page of them: while Withings says `more`, ask again with its `offset`.
	 */
	async getMeasurements(accessToken: string, from: Date, to?: Date) {
		const measuregrps: z.output<typeof measureSchema>["body"]["measuregrps"] =
			[];
		let offset: number | undefined;

		for (;;) {
			const searchParams = new URLSearchParams();

			searchParams.append("action", "getmeas");
			searchParams.append("meastypes", "1,4,5,6,8,9,10,76,88,91,155,167,170");
			searchParams.append("category", "1");
			searchParams.append("startdate", dayjs(from).unix().toString());
			searchParams.append("enddate", dayjs(to).unix().toString());
			if (offset !== undefined) searchParams.append("offset", String(offset));

			const { data, error } = await fetcher(
				`${this.baseUrl}/measure?${searchParams.toString()}`,
				z.discriminatedUnion("status", [errorSchema, measureSchema]),
				{
					method: "POST",
					headers: {
						Authorization: `Bearer ${accessToken}`,
					},
				},
			);

			if (error || data.status === 1) {
				logFailure("measurement fetch", error);

				return {
					success: false,
					data: null,
				} as const;
			}

			measuregrps.push(...data.body.measuregrps);
			const next = data.body.offset;
			// An offset that doesn't move would ask for the same page forever.
			if (!data.body.more || next == null || next === offset) {
				return {
					success: true,
					data: { ...data.body, measuregrps },
				} as const;
			}
			offset = next;
		}
	}

	async syncMeasurements(
		integration: typeof schema.integrations.$inferSelect,
		from: Date,
		to?: Date,
	) {
		if (!integration.refreshToken) {
			return err("No refresh token");
		}

		const { success, data: accessTokenData } = await this.refreshAccessToken(
			decrypt(integration.refreshToken),
		);

		if (!success) {
			return err("Failed to refresh access token");
		}

		await db
			.update(schema.integrations)
			.set({
				accessToken: encrypt(accessTokenData.access_token),
				refreshToken: encrypt(accessTokenData.refresh_token),
				scope: accessTokenData.scope,
				expiresAt: new Date(Date.now() + accessTokenData.expires_in * 1000),
			})
			// Only over the token this sync used: a reconnect meanwhile wins.
			.where(
				and(
					eq(schema.integrations.id, integration.id),
					eq(schema.integrations.userId, integration.userId),
					eq(schema.integrations.refreshToken, integration.refreshToken),
				),
			);

		const { success: measurementSuccess, data: measurementData } =
			await this.getMeasurements(accessTokenData.access_token, from, to);

		if (!measurementSuccess) {
			return err("Failed to fetch data");
		}

		let imported = 0;

		for (const { date, measures } of measurementData.measuregrps) {
			const obsDate = dayjs.unix(date).toDate();

			const baseObservations: (typeof schema.observations.$inferInsert)[] = [];

			for (const measure of measures) {
				if (!(measure.type in measurementsMapping)) {
					console.log(`Skipping unknown measure type: ${measure.type}`);

					continue;
				}

				const { key, name, unit } =
					measurementsMapping[measure.type as keyof typeof measurementsMapping];

				baseObservations.push({
					source: "withings" as const,
					type: key,
					label: name,
					unit,
					value: +(measure.value * 10 ** measure.unit).toFixed(2),
					observedAt: obsDate,
					userId: integration.userId,
					integrationId: integration.id,
				});
			}

			const weight = baseObservations.find((o) => o.type === "weight")?.value;
			const muscleMassKg = baseObservations.find(
				(o) => o.type === "muscle_mass",
			)?.value;
			const boneMassKg = baseObservations.find(
				(o) => o.type === "bone_mass",
			)?.value;

			const derivedObservations: typeof baseObservations = [];

			if (weight && muscleMassKg) {
				const muscleMassPct = (muscleMassKg / weight) * 100;

				derivedObservations.push({
					source: "withings",
					type: "muscle_mass_pct",
					label: "Muscle Mass (%)",
					unit: "%",
					value: +muscleMassPct.toFixed(1),
					observedAt: obsDate,
					userId: integration.userId,
					integrationId: integration.id,
				});
			}

			if (weight && boneMassKg) {
				const boneMassPct = (boneMassKg / weight) * 100;

				derivedObservations.push({
					source: "withings",
					type: "bone_mass_pct",
					label: "Bone Mass (%)",
					unit: "%",
					value: +boneMassPct.toFixed(1),
					observedAt: obsDate,
					userId: integration.userId,
					integrationId: integration.id,
				});
			}

			const allObservations = [...baseObservations, ...derivedObservations];
			// A group of only types we don't map: an empty insert is an error.
			if (allObservations.length === 0) continue;

			const { length } = await db
				.insert(schema.observations)
				.values(allObservations)
				.onConflictDoUpdate({
					target: [
						schema.observations.userId,
						schema.observations.observedAt,
						schema.observations.type,
						schema.observations.source,
					],
					set: {
						value: sql`excluded.value`,
						integrationId: sql`excluded.integration_id`,
					},
				})
				.returning();

			imported += length;
		}

		return ok(imported);
	}
}
