import { Hono } from "hono";
import { describeRoute, validator } from "hono-openapi";
import { z } from "zod";
import {
	catalogue,
	labsSummary,
	listMarkers,
	markerSeries,
} from "../lib/documents";

const app = new Hono();

/**
 * Blood markers over time, from the member's accepted lab results, in each
 * marker's canonical unit. A flag means only "outside the lab's reference
 * range": nothing here is a diagnosis.
 */
export default app
	/** The catalogue, then the caller's own markers (`custom: true`). */
	.get(
		"/catalogue",
		describeRoute({ tags: ["Labs"], summary: "The marker catalogue" }),
		(c) => c.json(catalogue(c.var.user.id)),
	)
	.get(
		"/markers",
		describeRoute({ tags: ["Labs"], summary: "List blood markers" }),
		(c) => c.json(listMarkers(c.var.user.id)),
	)
	.get(
		"/markers/:key",
		describeRoute({ tags: ["Labs"], summary: "One marker over time" }),
		validator("param", z.object({ key: z.string() })),
		(c) => {
			const series = markerSeries(c.var.user.id, c.req.valid("param").key);
			return series ? c.json(series) : c.json({ error: "Not found" }, 404);
		},
	)
	.get(
		"/summary",
		describeRoute({ tags: ["Labs"], summary: "Labs summary" }),
		(c) => c.json(labsSummary(c.var.user.id)),
	);
