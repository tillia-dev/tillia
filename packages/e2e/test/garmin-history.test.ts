/**
 * A Garmin history import, end to end with nothing real in it: the real API
 * (temp database, local sign-in), the real packages/garmin/main.py spawned
 * by the server as in production, and a fake `garminconnect` package
 * (garmin-fake/) standing in for Garmin Connect, for an account whose watch
 * data starts 2023-03-01. The member connects with no start date: the import
 * walks back from this month on its own, so every month from the first data
 * to today must hold every metric, nothing may exist before it, and the walk
 * must have stopped 12 empty months past the first data.
 *
 * Slow (about 2,900 days, several calls each): `bun run test:e2e`.
 */
import { Database } from "bun:sqlite";
import { afterAll, beforeAll, expect, test } from "bun:test";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const OWNER = { email: "owner@example.com", password: "correct horse battery" };
const FIRST_DATA = "2023-03";
/** 12 empty months (2022-03 to 2023-02) later, the walk is over: the next to import. */
const STOPPED_AT = "2022-02";

/** What the fake provides and the importer stores, daily. */
const METRICS = [
	"sleep_score",
	"sleep_total_hours",
	"sleep_deep_hours",
	"sleep_light_hours",
	"sleep_rem_hours",
	"sleep_awake_hours",
	"resting_heart_rate",
	"heart_rate_max",
	"heart_rate_min",
	"heart_rate",
	"hrv_last_night_avg",
	"hrv_low_upper",
	"hrv_balanced_low",
	"hrv_balanced_upper",
	"hrv_marker_value",
	"sleep_respiration_avg",
	"sleep_spo2_avg",
	"stress_avg",
	"body_battery_charged",
	"body_battery_drained",
	"body_battery_highest",
	"body_battery_lowest",
	"steps",
	"calories_total",
	"calories_active",
	"calories_resting",
	"intensity_minutes_moderate",
	"intensity_minutes_vigorous",
];
/**
 * What every finished month holds: each sport the fake records, one Tillia
 * has no kind for included. The current month is left out, as some (the
 * first Friday's underwater hockey, a hike) may not have happened yet.
 */
const ACTIVITY_TYPES = [
	"running",
	"treadmill_running",
	"trail_running",
	"road_biking",
	"indoor_cycling",
	"lap_swimming",
	"hiking",
	"underwater_hockey",
	"strength_training",
];

let dir: string;
let origin: string;
let server: Bun.Subprocess | undefined;
let fakeLog: string;
let serverLog: string;

async function freePort() {
	const probe = Bun.serve({ port: 0, fetch: () => new Response() });
	const { port } = probe;
	probe.stop(true);
	return port;
}

/** The months from `from` (YYYY-MM) to this one. */
function monthsUntilNow(from: string) {
	const months: string[] = [];
	const now = new Date();
	const end = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
	let [y, m] = from.split("-").map(Number) as [number, number];
	for (;;) {
		const key = `${y}-${String(m).padStart(2, "0")}`;
		months.push(key);
		if (key === end) return months;
		m++;
		if (m > 12) {
			m = 1;
			y++;
		}
	}
}

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "tillia-e2e-"));
	origin = `http://127.0.0.1:${await freePort()}`;
	fakeLog = join(dir, "fake-garmin-calls.log");
	serverLog = join(dir, "server.log");

	// The server starts main.py with a fixed environment (PATH, not
	// PYTHONPATH), so the fake goes in through a `python3` found first on
	// PATH: it names the fake package and the call log, then runs the real one.
	const python = Bun.which("python3");
	if (!python) throw new Error("python3 is needed on PATH");
	const bin = join(dir, "bin");
	await Bun.$`mkdir -p ${bin}`;
	const shim = join(bin, "python3");
	await writeFile(
		shim,
		`#!/bin/sh\nexport PYTHONPATH='${join(import.meta.dir, "../garmin-fake")}'\nexport FAKE_GARMIN_LOG='${fakeLog}'\nexec '${python}' "$@"\n`,
	);
	await chmod(shim, 0o755);

	server = Bun.spawn(
		[process.execPath, join(import.meta.dir, "../../api/src/index.ts")],
		{
			// Not the api package's directory: Bun would load a .env found there.
			cwd: dir,
			env: {
				PATH: `${bin}:${Bun.env.PATH ?? ""}`,
				PORT: new URL(origin).port,
				ORIGIN: origin,
				DB_FILE_NAME: join(dir, "sqlite.db"),
				ENCRYPTION_KEY:
					"3f9a1c0e7b2d4f6a8c1e3b5d7f9a2c4e6b8d0f1a3c5e7b9d2f4a6c8e0b1d3f5a",
				TILLIA_ADMIN_EMAIL: OWNER.email,
				TILLIA_ADMIN_PASSWORD: OWNER.password,
				AI_BASE_URL: "",
			},
			stdout: Bun.file(serverLog),
			stderr: Bun.file(serverLog),
		},
	);
	for (let i = 0; i < 200; i++) {
		const up = await fetch(`${origin}/health`).catch(() => undefined);
		if (up?.ok) return;
		await Bun.sleep(50);
	}
	throw new Error(`tillia didn't start: ${await readFile(serverLog, "utf8")}`);
});

afterAll(async () => {
	server?.kill();
	await server?.exited;
	if (Bun.env.E2E_KEEP) console.log(`kept ${dir}`);
	else await rm(dir, { recursive: true, force: true });
});

test(
	"a history import with no start date holds every month the watch has data for, none before, and stops 12 empty months on",
	async () => {
		const login = await fetch(`${origin}/auth/login`, {
			method: "POST",
			headers: { "Content-Type": "application/json", origin },
			body: JSON.stringify(OWNER),
		});
		expect(login.status).toBe(204);
		const cookie =
			login.headers
				.getSetCookie()
				.find((c) => c.startsWith("tillia_session="))
				?.split(";")[0] ?? "";

		const status = await fetch(`${origin}/api/garmin/status`, {
			headers: { cookie },
		});
		expect(await status.json()).toMatchObject({ available: true });

		const connect = await fetch(`${origin}/api/garmin/connect`, {
			method: "POST",
			headers: { "Content-Type": "application/json", origin, cookie },
			body: JSON.stringify({
				email: "runner@example.com",
				password: "fake",
			}),
		});
		expect(connect.status).toBe(201);

		const db = new Database(join(dir, "sqlite.db"), { readonly: true });
		const started = Date.now();
		type Job = {
			status: string;
			error: string | null;
			cursor: string | null;
			empty_months: number;
		};
		let job: Job | null = null;
		while (Date.now() - started < 28 * 60_000) {
			job = db
				.query<Job, []>(
					"select status, error, cursor, empty_months from jobs order by created_at desc limit 1",
				)
				.get();
			if (job && (job.status === "done" || job.status === "failed")) break;
			await Bun.sleep(1000);
		}
		console.log(
			`job: ${job?.status} (${Math.round((Date.now() - started) / 1000)} s) error: ${job?.error}`,
		);

		// Coverage by month, printed whatever the verdict.
		const month = (col: string) =>
			`strftime('%Y-%m', ${col}, 'unixepoch', 'localtime')`;
		const obs = db
			.query<{ month: string; type: string; n: number }, []>(
				`select ${month("observed_at")} as month, type, count(*) as n from observations where source = 'garmin' group by 1, 2`,
			)
			.all();
		const acts = db
			.query<{ month: string; type: string; n: number }, []>(
				`select ${month("start_time_gmt")} as month, type_key as type, count(*) as n from activities group by 1, 2`,
			)
			.all();
		const nights = db
			.query<{ month: string; n: number }, []>(
				`select strftime('%Y-%m', date) as month, count(*) as n from sleep_nights group by 1`,
			)
			.all();

		const have = new Set(obs.map((r) => `${r.month}/${r.type}`));
		const haveActs = new Set(acts.map((r) => `${r.month}/${r.type}`));
		const expected = monthsUntilNow(FIRST_DATA);
		const missing: string[] = [];
		for (const m of expected) {
			for (const t of METRICS)
				if (!have.has(`${m}/${t}`)) missing.push(`${m} ${t}`);
			for (const t of m === expected.at(-1) ? [] : ACTIVITY_TYPES)
				if (!haveActs.has(`${m}/${t}`)) missing.push(`${m} activity:${t}`);
			if (!nights.some((r) => r.month === m)) missing.push(`${m} sleep_nights`);
		}
		const early = [...obs, ...acts, ...nights].filter(
			(r) => r.month < FIRST_DATA,
		);

		const rows = [
			...new Set([...obs.map((r) => r.month), ...acts.map((r) => r.month)]),
		]
			.sort()
			.map((m) => {
				const metrics = new Set(
					obs.filter((r) => r.month === m).map((r) => r.type),
				);
				const kinds = acts.filter((r) => r.month === m).map((r) => r.type);
				return `${m}: ${metrics.size}/${METRICS.length} metrics, activity types ${kinds.length}/${ACTIVITY_TYPES.length}`;
			});
		console.log(`coverage by month:\n${rows.join("\n")}`);
		console.log(`missing (${missing.length}):\n${missing.join("\n")}`);
		console.log(
			`before ${FIRST_DATA}: ${early.length} groups ${JSON.stringify(early.slice(0, 5))}`,
		);

		// What main.py asked the fake for, per method.
		const calls = (await readFile(fakeLog, "utf8").catch(() => ""))
			.split("\n")
			.filter(Boolean);
		const byMethod = new Map<string, string[]>();
		for (const line of calls) {
			const [method, ...args] = line.split(" ");
			byMethod.set(method ?? "", [
				...(byMethod.get(method ?? "") ?? []),
				args.join(" "),
			]);
		}
		for (const [method, args] of byMethod) {
			const dates = args
				.flatMap((a) => a.match(/\d{4}-\d{2}-\d{2}/g) ?? [])
				.sort();
			console.log(
				`fake call ${method}: ${args.length} calls, ${dates[0] ?? "-"} .. ${dates.at(-1) ?? "-"}`,
			);
		}

		expect(job?.status).toBe("done");
		expect(job?.error).toBeNull();
		expect(job?.cursor).toBe(STOPPED_AT);
		expect(job?.empty_months).toBe(12);
		expect(early).toEqual([]);
		expect(missing).toEqual([]);
	},
	30 * 60_000,
);
