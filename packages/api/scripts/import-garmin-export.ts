/**
 * Fills a member's sleep nights from Garmin's account export, for the nights
 * Garmin's API no longer details.
 *
 *   bun scripts/import-garmin-export.ts <export-dir> <fit-dir> <user-id>
 *
 * `export-dir` is the unzipped export (it holds DI_CONNECT/); `fit-dir` holds
 * the FIT files of DI-Connect-Uploaded-Files/UploadedFiles_*.zip, unzipped.
 * A night already stored is left as it is: the API's copy wins. Writes to the
 * database DB_FILE_NAME names, like the server.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import {
	FIT_FILE,
	fileType,
	type HeartRateSample,
	heartRates,
	type LocalOffset,
	localOffsets,
	nightFromExport,
	offsetAt,
	type SleepLevel,
	type SleepSummary,
	sleepLevels,
} from "../src/lib/garmin/export";
import { decodeFit } from "../src/lib/garmin/fit";

const [exportDir, fitDir, userId] = process.argv.slice(2);
if (!exportDir || !fitDir || !userId) {
	console.error(
		"usage: bun scripts/import-garmin-export.ts <export-dir> <fit-dir> <user-id>",
	);
	process.exit(1);
}

const [integration] = await db
	.select()
	.from(schema.integrations)
	.where(
		and(
			eq(schema.integrations.userId, userId),
			eq(schema.integrations.vendor, "garmin"),
		),
	)
	.limit(1);
if (!integration) throw new Error(`No Garmin integration for ${userId}`);

const levels: SleepLevel[] = [];
const heart: HeartRateSample[] = [];
const offsets: LocalOffset[] = [];
let unreadable = 0;
for (const name of readdirSync(fitDir).filter((n) => n.endsWith(".fit"))) {
	let messages: ReturnType<typeof decodeFit>;
	try {
		messages = decodeFit(await Bun.file(join(fitDir, name)).bytes());
	} catch (e) {
		unreadable++;
		console.error(`${name}: ${String(e)}`);
		continue;
	}
	const type = fileType(messages);
	if (type === FIT_FILE.sleep) levels.push(...sleepLevels(messages));
	if (type === FIT_FILE.monitoring) {
		heart.push(...heartRates(messages));
		offsets.push(...localOffsets(messages));
	}
}
levels.sort((a, b) => a.time - b.time);
heart.sort((a, b) => a.time - b.time);
offsets.sort((a, b) => a.time - b.time);

const wellness = join(exportDir, "DI_CONNECT/DI-Connect-Wellness");
const summaries: SleepSummary[] = [];
for (const name of readdirSync(wellness).filter((n) =>
	n.endsWith("sleepData.json"),
)) {
	summaries.push(...(await Bun.file(join(wellness, name)).json()));
}

/** The entries of a time-sorted list from `from` to `to` (unix seconds). */
function window<T extends { time: number }>(
	list: T[],
	from: number,
	to: number,
) {
	let lo = 0;
	let hi = list.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if ((list[mid] as T).time < from) lo = mid + 1;
		else hi = mid;
	}
	const out: T[] = [];
	for (let i = lo; i < list.length && (list[i] as T).time <= to; i++) {
		out.push(list[i] as T);
	}
	return out;
}

let inserted = 0;
let kept = 0;
let noStages = 0;
let noOffset = 0;
for (const summary of summaries) {
	if (!summary.sleepStartTimestampGMT || !summary.sleepEndTimestampGMT) {
		continue;
	}
	const start = Date.parse(`${summary.sleepStartTimestampGMT}Z`) / 1000;
	const end = Date.parse(`${summary.sleepEndTimestampGMT}Z`) / 1000;
	// The offset on waking, as the API gives it (it differs on a clock change).
	const offsetMs = offsetAt(offsets, end);
	if (offsetMs === undefined) {
		noOffset++;
		continue;
	}
	// A level closes a stretch, so the night's last one may come just after it.
	const night = nightFromExport(
		summary,
		window(levels, start, end + 3600),
		window(heart, start, end),
		offsetMs,
	);
	if (!night) {
		noStages++;
		continue;
	}
	const rows = await db
		.insert(schema.sleepNights)
		.values({ ...night, userId, integrationId: integration.id })
		.onConflictDoNothing({
			target: [schema.sleepNights.userId, schema.sleepNights.date],
		})
		.returning({ id: schema.sleepNights.id });
	if (rows.length) inserted++;
	else kept++;
}

console.log(
	JSON.stringify({
		summaries: summaries.length,
		inserted,
		alreadyStored: kept,
		noStages,
		noOffset,
		unreadableFiles: unreadable,
	}),
);
process.exit(0);
