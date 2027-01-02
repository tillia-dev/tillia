// /api/usage: the daily report of a Tillia server whose owner said yes
// (packages/api/src/lib/usage-report.ts), and its deletion when they say no.
// What is kept, and for how long, is promised in sites/docs/operations.mdx:
// the report's own fields and the day, never an address or a header.

type Value = string | number;
interface Statement {
	run(): Promise<unknown>;
}
export interface Database {
	prepare(sql: string): { bind(...values: Value[]): Statement };
	batch(statements: Statement[]): Promise<unknown>;
}

export const VERSION = /^\d{1,3}(\.\d{1,3}){2}$/;
export const utcDay = (date = new Date()) => date.toISOString().slice(0, 10);

const ID = /^[0-9a-f]{64}$/;
const CPUS = ["x64", "arm64", "other"];
const MEMBERS = ["1", "2-5", "6+"];
const VENDORS = ["garmin", "whoop", "withings"];

const keys = (value: object) => Object.keys(value).sort().join();
const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);
const oneOf = (list: string[], value: unknown): value is string =>
	typeof value === "string" && list.includes(value);

/** A report with exactly the promised fields, each one of its few values. */
function parseReport(body: unknown) {
	if (
		!isObject(body) ||
		keys(body) !== "cpu,features,id,integrations,members,version"
	)
		return;
	const { id, version, cpu, members, features, integrations } = body;
	if (typeof id !== "string" || !ID.test(id)) return;
	if (typeof version !== "string" || !VERSION.test(version)) return;
	if (!oneOf(CPUS, cpu) || !oneOf(MEMBERS, members)) return;
	if (
		!isObject(features) ||
		keys(features) !== "documents,mcp,newDesign,syncAlerts" ||
		!Object.values(features).every((v) => typeof v === "boolean")
	)
		return;
	if (
		!Array.isArray(integrations) ||
		!integrations.every((v) => oneOf(VENDORS, v)) ||
		new Set(integrations).size !== integrations.length
	)
		return;
	return {
		id,
		version,
		cpu,
		members,
		features: {
			documents: Number(features.documents),
			mcp: Number(features.mcp),
			syncAlerts: Number(features.syncAlerts),
			newDesign: Number(features.newDesign),
		},
		integrations: integrations as string[],
	};
}

// The same report twice in a day is one: a server that got no answer resends.
function save(
	db: Database,
	report: NonNullable<ReturnType<typeof parseReport>>,
) {
	const { id, version, cpu, members, features, integrations } = report;
	const day = utcDay();
	return db.batch([
		db
			.prepare(
				`INSERT INTO hosts (id, cpu, first_day, last_day) VALUES (?, ?, ?, ?)
				ON CONFLICT (id) DO UPDATE SET cpu = excluded.cpu, last_day = excluded.last_day`,
			)
			.bind(id, cpu, day, day),
		db
			.prepare(
				`INSERT OR REPLACE INTO host_usage
				(host, day, members, documents, mcp, sync_alerts, new_design)
				VALUES (?, ?, ?, ?, ?, ?, ?)`,
			)
			.bind(
				id,
				day,
				members,
				features.documents,
				features.mcp,
				features.syncAlerts,
				features.newDesign,
			),
		// Only a version other than the one it was last on.
		db
			.prepare(
				`INSERT OR REPLACE INTO host_updates (host, day, version)
				SELECT ?, ?, ? WHERE ? IS NOT
				(SELECT version FROM host_updates WHERE host = ? ORDER BY day DESC LIMIT 1)`,
			)
			.bind(id, day, version, version, id),
		...integrations.map((vendor) =>
			db
				.prepare(
					`INSERT INTO host_integrations (host, vendor, first_day, last_day)
					VALUES (?, ?, ?, ?)
					ON CONFLICT (host, vendor) DO UPDATE SET last_day = excluded.last_day`,
				)
				.bind(id, vendor, day, day),
		),
	]);
}

export async function usage(request: Request, db: Database) {
	if (request.method !== "POST" && request.method !== "DELETE")
		return new Response("Method not allowed", {
			status: 405,
			headers: { Allow: "POST, DELETE" },
		});
	const body: unknown = await request.json().catch(() => undefined);
	try {
		if (request.method === "DELETE") {
			const id = isObject(body) ? body.id : undefined;
			if (typeof id !== "string" || !ID.test(id))
				return new Response("Not an ID", { status: 400 });
			// The tables' foreign keys take the rest with it.
			await db.prepare("DELETE FROM hosts WHERE id = ?").bind(id).run();
		} else {
			const report = parseReport(body);
			if (!report) return new Response("Not a usage report", { status: 400 });
			await save(db, report);
		}
	} catch (error) {
		// The server asks again within the hour.
		console.error("usage report not saved:", error);
		return new Response("Not saved", { status: 503 });
	}
	return new Response(null, { status: 204 });
}

/** 13 months: a year can be compared with the one before, and no more. */
const KEPT_DAYS = 396;

/** Daily: deletes what is older than promised. */
export function deleteOld(db: Database, now = new Date()) {
	const oldest = utcDay(new Date(now.getTime() - KEPT_DAYS * 86_400_000));
	return db.batch([
		db.prepare("DELETE FROM host_usage WHERE day < ?").bind(oldest),
		db.prepare("DELETE FROM hosts WHERE last_day < ?").bind(oldest),
	]);
}
