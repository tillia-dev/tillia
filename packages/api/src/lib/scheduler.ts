/**
 * The periodic sync, in-process: every `intervalMinutes`, `run` (every
 * member's integrations, lib/sync.ts), the first time `firstDelayMs` after
 * the start so a boot isn't held up by it. A tick while the previous run is
 * still going is skipped, never stacked: the garmin service is one process,
 * and two runs would interleave its logins. A run that throws is logged and
 * the next tick runs as usual. 0 (or less) disables it: null.
 */
export function startScheduler({
	intervalMinutes,
	run,
	firstDelayMs = 30_000,
	log = console.log,
}: {
	intervalMinutes: number;
	run: () => Promise<unknown>;
	firstDelayMs?: number;
	log?: (line: string) => void;
}) {
	if (!(intervalMinutes > 0)) {
		log("sync: the periodic sync is off (TILLIA_SYNC_INTERVAL_MINUTES=0)");
		return null;
	}
	let running = false;
	const tick = async () => {
		if (running) {
			log("sync: the previous run is still going, skipping this one");
			return;
		}
		running = true;
		log("sync: running");
		try {
			await run();
		} catch (e) {
			log(`sync: the run failed: ${e}`);
		} finally {
			running = false;
		}
	};
	let interval: ReturnType<typeof setInterval> | undefined;
	const first = setTimeout(() => {
		void tick();
		interval = setInterval(tick, intervalMinutes * 60_000);
	}, firstDelayMs);
	log(
		`sync: every ${intervalMinutes} minutes, the first in ${Math.round(firstDelayMs / 1000)} s`,
	);
	return {
		stop() {
			clearTimeout(first);
			clearInterval(interval);
		},
	};
}
