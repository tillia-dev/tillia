/**
 * The usage report: once a day, what this install runs and which features are
 * in use, sent to tillia.dev under a random ID. Only after the owner said yes,
 * in onboarding or Settings; saying no deletes what was kept. The report is
 * listed field by field in sites/docs/operations.mdx, and is what the owner
 * agreed to: a field added here needs asking them again, not only new docs.
 *
 * Nothing in it may say something about a person's health, and an install is
 * often one person: no cycle tracking, no reading, no name, no count that
 * moves with someone's day.
 */
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { and, eq, gt, isNotNull, ne } from "drizzle-orm";
import { z } from "zod";
import { authMode, dataDir, doNotTrack } from "../config";
import { db } from "../db";
import * as schema from "../db/schema";
import { version } from "./update-check";

const USAGE_URL = "https://tillia.dev/api/usage";
const HOUR = 60 * 60 * 1000;
const FILE = join(dataDir, "usage-report.json");

// An owner said yes, so there has to be one who can say no: with OpenID
// Connect, Tillia knows of none.
const allowed = !doNotTrack && authMode.kind === "local";

const savedState = z.object({
	/** Whether the owner has answered. */
	asked: z.boolean(),
	/** This install's ID, made by a yes and gone with a no. */
	id: z.string().nullable(),
	/** The last UTC day tillia.dev took a report. */
	day: z.string().nullable(),
	/** IDs given up, until tillia.dev has deleted what it kept under them. */
	forget: z.array(z.string()),
});
type State = z.infer<typeof savedState>;

// Read and written in one go, never across an await, so a choice and a report
// under way can't undo each other. Unreadable is unanswered: nothing is sent.
function read(file: string): State {
	try {
		return savedState.parse(JSON.parse(readFileSync(file, "utf8")));
	} catch {
		return { asked: false, id: null, day: null, forget: [] };
	}
}
const write = (file: string, state: State) =>
	writeFileSync(file, JSON.stringify(state));

/** Yes or no, as the owner last said; null until they have. */
export function usageChoice(file = FILE) {
	const state = read(file);
	return state.asked ? state.id !== null : null;
}

export function chooseUsage(on: boolean, file = FILE) {
	const state = read(file);
	if (on) write(file, { ...state, asked: true, id: state.id ?? randomUUID() });
	else
		write(file, {
			asked: true,
			id: null,
			day: null,
			forget: state.id ? [...state.forget, state.id] : state.forget,
		});
}

/** tillia.dev is told a hash: its tables never hold the ID this server keeps. */
const hash = (id: string) => createHash("sha256").update(id).digest("hex");

/** What a report says, bar the ID. Yes, no and a range: never who or how often. */
export async function usageReport() {
	const any = async (rows: Promise<unknown[]>) => (await rows).length > 0;
	const [members, documents, mcp, syncAlerts, newDesign, connected] =
		await Promise.all([
			db.$count(schema.users),
			any(
				db.select({ id: schema.documents.id }).from(schema.documents).limit(1),
			),
			any(
				db
					.select({ id: schema.oauthTokens.id })
					.from(schema.oauthTokens)
					.where(gt(schema.oauthTokens.expiresAt, new Date()))
					.limit(1),
			),
			any(
				db
					.select({ id: schema.users.id })
					.from(schema.users)
					.where(isNotNull(schema.users.ntfyTopic))
					.limit(1),
			),
			db.$count(
				schema.featureFlags,
				and(
					eq(schema.featureFlags.flag, "new-design"),
					eq(schema.featureFlags.enabled, true),
				),
			),
			db
				.selectDistinct({ vendor: schema.integrations.vendor })
				.from(schema.integrations)
				.where(ne(schema.integrations.vendor, "manual")),
		]);
	return {
		version,
		cpu:
			process.arch === "x64" || process.arch === "arm64"
				? process.arch
				: "other",
		members: members > 5 ? "6+" : members > 1 ? "2-5" : "1",
		features: { documents, mcp, syncAlerts, newDesign: newDesign > 0 },
		integrations: connected.map((i) => i.vendor).sort(),
	};
}

async function send(url: string, method: "POST" | "DELETE", body: object) {
	const res = await fetch(url, {
		method,
		// In the body, not the address: addresses end up in logs.
		headers: { "Content-Type": "application/json", "User-Agent": "tillia" },
		body: JSON.stringify(body),
		redirect: "error",
		signal: AbortSignal.timeout(10_000),
	});
	if (!res.ok) throw new Error(`tillia.dev answered ${res.status}`);
}

/** Deletes what was given up, then sends today's report if there is a yes. */
async function exchange({
	file = FILE,
	url = USAGE_URL,
	now = new Date(),
}: {
	file?: string;
	url?: string;
	now?: Date;
}) {
	// Taken as a no, so that undoing the setting doesn't bring reports back.
	if (!allowed && read(file).id) chooseUsage(false, file);

	for (const id of read(file).forget) {
		await send(url, "DELETE", { id: hash(id) });
		const state = read(file);
		write(file, { ...state, forget: state.forget.filter((f) => f !== id) });
	}

	const { id, day } = read(file);
	const today = now.toISOString().slice(0, 10);
	if (!id || day === today) return;
	const report = await usageReport();
	await send(url, "POST", { id: hash(id), ...report });
	// They may have said no meanwhile: that stands, and the next turn deletes.
	const state = read(file);
	if (state.id === id) write(file, { ...state, day: today });
}

// One at a time: a deletion must not overtake the report it is to delete.
let turn = Promise.resolve();
export function exchangeUsage(options: Parameters<typeof exchange>[0] = {}) {
	turn = turn.then(() =>
		exchange(options).catch((e) =>
			console.log(`usage report: trying again within the hour (${e})`),
		),
	);
	return turn;
}

// As with the update check, only the image sends: a development server keeps
// the choice and nothing leaves it.
const sends = Bun.env.NODE_ENV === "production";

/** Acts on a choice just made, rather than within the hour. */
export function usageChosen() {
	if (sends) void exchangeUsage();
}

/** Now, then every hour: a new day's report, or what failed before. */
export function startUsageReports() {
	if (!sends) return;
	void exchangeUsage();
	setInterval(() => void exchangeUsage(), HOUR);
}
