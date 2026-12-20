import { generateSpecs } from "hono-openapi";
import { routes } from "./app";
import { credentials } from "./auth";

/**
 * The OpenAPI document for /api, generated from the routes themselves: the
 * validators give the parameters and bodies, `requireAuth` the security,
 * `describeRoute` the summaries. The docs' API reference is this document
 * (sites/docs/api-reference/openapi.json, `bun run openapi`), and a test
 * fails when the committed copy is behind the code.
 */
export async function openApiDocument() {
	const document = await generateSpecs(routes, {
		includeEmptyPaths: true,
		documentation: {
			info: {
				title: "Tillia API",
				version: "1",
				description:
					"The API the Tillia web app uses. Every route answers for the caller only: a member never sees another member's data.",
			},
			servers: [
				{
					url: "https://{origin}",
					description: "Your Tillia server (ORIGIN)",
					variables: { origin: { default: "tillia.example.com" } },
				},
			],
			components: {
				securitySchemes: Object.fromEntries(
					Object.entries(credentials).map(([name, c]) => [name, c.openapi]),
				),
			},
		},
	});
	// Responses aren't typed yet: say every operation has a success.
	for (const item of Object.values(document.paths))
		for (const operation of Object.values(item ?? {}))
			if (
				typeof operation === "object" &&
				operation !== null &&
				"responses" in operation &&
				!Object.keys(operation.responses ?? {}).some((s) => s.startsWith("2"))
			)
				operation.responses = {
					200: { description: "OK" },
					...operation.responses,
				};
	return document;
}
