import { join } from "node:path";
import { app } from "./app";
import { ensureOwner } from "./auth";
import { dataDir, port, syncIntervalMinutes } from "./config";
import { rematchResults, resumeReading } from "./lib/documents";
import { forgetOrphanedAccounts } from "./lib/garmin/accounts";
import { startGarminService } from "./lib/garmin/service";
import { resumeJobs } from "./lib/jobs";
import { startScheduler } from "./lib/scheduler";
import { syncEveryone } from "./lib/sync";
import { startUpdateCheck } from "./lib/update-check";
import { startUsageReports } from "./lib/usage-report";

export type { AppType } from "./app";
export type { DocumentKind } from "./lib/document-reader";
export type {
	DocumentDetail,
	DocumentStatus,
	DocumentSummary,
	LabResult,
	LabsSummary,
	MarkerOverview,
	MarkerSeries,
} from "./lib/documents";
// Re-exported for the web app, which renders these payloads and would
// otherwise restate every field. Type-only, so importing it pulls no server
// code into the bundle.
export type * from "./lib/garmin/types";

// Local mode: the owner's account exists and TILLIA_ADMIN_PASSWORD opens it.
await ensureOwner();

// Saved Garmin sessions whose integration is gone, before anything uses them.
await forgetOrphanedAccounts();

// The garmin service, as a child process, unless it runs elsewhere or is
// off. Its Garmin sessions live beside the database, on the data volume.
const garmin = await startGarminService({ tokenDir: join(dataDir, "garmin") });

const server = Bun.serve({
	port,
	// A sync (a Garmin backfill especially) can take minutes to answer.
	idleTimeout: 0,
	fetch: app.fetch,
});

console.log(`tillia on http://localhost:${port}`);

// The database is open and migrated (app.ts imported it): read the documents
// a restart interrupted, or that waited for a reading service.
rematchResults();
resumeReading();
// Background imports a restart interrupted, then whatever is queued.
void resumeJobs();

// Every member's integrations, periodically, starting shortly after now.
const scheduler = startScheduler({
	intervalMinutes: syncIntervalMinutes,
	run: syncEveryone,
});

startUpdateCheck();
startUsageReports();

// `docker stop` (SIGTERM) and Ctrl-C: the garmin child goes with the server.
// As a container's PID 1 nothing does this by default.
let stopping = false;
async function shutdown(signal: string) {
	if (stopping) return;
	stopping = true;
	console.log(`${signal}: stopping`);
	scheduler?.stop();
	await garmin?.stop();
	await server.stop();
	process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
