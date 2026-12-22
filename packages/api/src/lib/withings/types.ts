import { z } from "zod";

// Withings puts its status in the body of an HTTP 200: 0 is success, any
// other number says what went wrong. Read into one shape, so a union with an
// answer's own schema narrows.
export const errorSchema = z
	.object({
		status: z.number().refine((status) => status !== 0),
		error: z.string().nullish(),
		body: z.unknown().nullish(),
	})
	.transform(({ status, error }) => ({
		status: "error" as const,
		code: status,
		error,
	}));

export const oauthSchema = z.object({
	status: z.literal(0),
	body: z.object({
		userid: z.coerce.number(),
		access_token: z.string(),
		refresh_token: z.string(),
		scope: z.string(),
		expires_in: z.number(),
	}),
});

export const measureSchema = z.object({
	status: z.literal(0),
	body: z.object({
		updatetime: z.number(),
		timezone: z.string(),
		// Paging: `more` says another page follows, and `offset` is what to
		// ask it with. Withings sends `more` as 0/1.
		more: z.union([z.boolean(), z.number()]).nullish(),
		offset: z.number().nullish(),
		measuregrps: z.array(
			z.object({
				grpid: z.number(),
				attrib: z.number(),
				date: z.number(),
				created: z.number(),
				modified: z.number(),
				category: z.number(),
				// Withings sends most optional-looking fields as an explicit null
				// on older/manual entries rather than omitting the key, so plain
				// .optional() rejects them - .nullish() everywhere it's not a
				// hard requirement to avoid failing the whole array over one
				// historical record.
				deviceid: z.string().nullish(),
				hash_deviceid: z.string().nullish(),
				measures: z
					.object({
						value: z.number(),
						type: z.number(),
						unit: z.number(),
						algo: z.number().nullish(),
						fm: z.number().nullish(),
						position: z.number().nullish(),
					})
					.array(),
				modelid: z.number().nullish(),
				model: z.string().nullable(),
				comment: z.string().nullable(),
				timezone: z.string().nullish(),
			}),
		),
	}),
});
