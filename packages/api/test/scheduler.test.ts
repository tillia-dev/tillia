/**
 * The periodic sync replaces an external cron: a self-hoster runs one
 * container and their data keeps arriving. What must hold: runs never stack
 * (the garmin service is one process, and two runs would interleave its
 * Garmin logins, which Garmin rate-limits and flags), a run that fails
 * doesn't end the schedule, the start isn't held up by the first run, and 0
 * really means off.
 */
import { expect, test } from "bun:test";
import { startScheduler } from "../src/lib/scheduler";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Minutes, for an interval of `ms` milliseconds. */
const every = (ms: number) => ms / 60_000;
const quiet = () => {};

test("a tick while a run is still going is skipped, not stacked", async () => {
	let active = 0;
	let most = 0;
	let runs = 0;
	const scheduler = startScheduler({
		intervalMinutes: every(10),
		firstDelayMs: 0,
		log: quiet,
		// Each run outlasts several ticks.
		run: async () => {
			runs++;
			active++;
			most = Math.max(most, active);
			await sleep(55);
			active--;
		},
	});
	await sleep(200);
	scheduler?.stop();
	expect(most).toBe(1);
	// Ticks did keep coming: more than one run, far fewer than the ~20 ticks.
	expect(runs).toBeGreaterThan(1);
	expect(runs).toBeLessThan(6);
});

test("a run that throws is logged, and the next tick runs as usual", async () => {
	const lines: string[] = [];
	let runs = 0;
	const scheduler = startScheduler({
		intervalMinutes: every(10),
		firstDelayMs: 0,
		log: (line) => lines.push(line),
		run: async () => {
			runs++;
			if (runs === 1) throw new Error("database is locked");
		},
	});
	await sleep(50);
	scheduler?.stop();
	expect(runs).toBeGreaterThan(1);
	expect(lines).toContain("sync: the run failed: Error: database is locked");
});

test("the first run waits for its delay: the start isn't held up by it", async () => {
	let runs = 0;
	const scheduler = startScheduler({
		intervalMinutes: 60,
		firstDelayMs: 30,
		log: quiet,
		run: async () => {
			runs++;
		},
	});
	expect(runs).toBe(0);
	await sleep(60);
	scheduler?.stop();
	expect(runs).toBe(1);
});

test("0 turns the periodic sync off: nothing is scheduled, ever", async () => {
	let runs = 0;
	const lines: string[] = [];
	const scheduler = startScheduler({
		intervalMinutes: 0,
		firstDelayMs: 0,
		log: (line) => lines.push(line),
		run: async () => {
			runs++;
		},
	});
	await sleep(30);
	expect(scheduler).toBeNull();
	expect(runs).toBe(0);
	expect(lines.join("\n")).toContain("off");
});

test("stop() ends the schedule", async () => {
	let runs = 0;
	const scheduler = startScheduler({
		intervalMinutes: every(5),
		firstDelayMs: 0,
		log: quiet,
		run: async () => {
			runs++;
		},
	});
	await sleep(20);
	scheduler?.stop();
	const after = runs;
	await sleep(30);
	expect(runs).toBe(after);
});
