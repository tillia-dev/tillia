/**
 * Once a day, asks tillia.dev for the latest version, so Settings can say when
 * there's a newer one. The request carries this version and nothing else, and
 * tillia.dev counts it (sites/landing/worker/index.ts), unless
 * TILLIA_DO_NOT_TRACK leaves the version out. On by default, so what it sends
 * never grows: anything more goes in the report an owner agrees to
 * (usage-report.ts).
 */
import { join } from "node:path";
import { z } from "zod";
import pkg from "../../../../package.json";
import { dataDir, doNotTrack, updateCheck } from "../config";

/** The release this server runs: release-please bumps the root package.json. */
export const version = pkg.version;

const VERSION_URL = "https://tillia.dev/api/version";
const HOUR = 60 * 60 * 1000;

// Strict, as it ends up in a link in the web app.
const latestVersion = z.string().regex(/^\d+\.\d+\.\d+$/);
const saved = z.object({ day: z.string(), latest: latestVersion.nullable() });

let latest: string | null = null;

/** The latest release, when it is newer than this server; null otherwise. */
export const newVersion = () =>
	latest && Bun.semver.order(latest, version) > 0 ? latest : null;

/**
 * Asks, unless this server already did on this UTC day. The day is kept in a
 * file beside the database, and before the request rather than after: restarts
 * and failures must not ask again, or one server would count as many.
 */
export async function checkForUpdate({
	file = join(dataDir, "update-check.json"),
	url = VERSION_URL,
	now = new Date(),
}: {
	file?: string;
	url?: string;
	now?: Date;
} = {}) {
	const day = now.toISOString().slice(0, 10);
	// No file yet, or not ours to read: as if never asked.
	const last = saved.safeParse(
		await Bun.file(file)
			.json()
			.catch(() => null),
	).data;
	latest = last?.latest ?? null;
	if (last?.day === day) return;
	await Bun.write(file, JSON.stringify({ day, latest }));

	try {
		// tillia.dev counts the versions it is told, so without one it's only asked.
		const res = await fetch(doNotTrack ? url : `${url}?v=${version}`, {
			// Bun's own would add its version.
			headers: { "User-Agent": "tillia" },
			redirect: "error",
			signal: AbortSignal.timeout(10_000),
		});
		if (!res.ok) throw new Error(`tillia.dev answered ${res.status}`);
		const body = latestVersion.safeParse(await res.text());
		if (!body.success) throw new Error("tillia.dev didn't send a version");
		latest = body.data;
	} catch (error) {
		console.log(`update check: no answer, trying again tomorrow (${error})`);
		return;
	}
	await Bun.write(file, JSON.stringify({ day, latest }));
	if (newVersion())
		console.log(`update check: ${latest} is out, this is ${version}`);
}

/** Checks now, then every hour whether a new day has begun. */
export function startUpdateCheck() {
	if (!updateCheck) {
		console.log("update check: off");
		return;
	}
	console.log(
		`update check: daily, sends tillia.dev ${doNotTrack ? "nothing about this server" : "this version and nothing else"} (TILLIA_UPDATE_CHECK=off turns it off)`,
	);
	const check = () =>
		void checkForUpdate().catch((e) => console.log(`update check: ${e}`));
	check();
	setInterval(check, HOUR);
}
