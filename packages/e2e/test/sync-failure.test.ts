/**
 * A Garmin sync failing and recovering, end to end with nothing real in it:
 * the real API, the real packages/garmin/main.py and the fake
 * `garminconnect` (garmin-fake/), which fails on demand. What Garmin raises
 * has to arrive as what the member can do about it, through both processes.
 */
import { Database } from "bun:sqlite";
import { afterAll, beforeAll, expect, test } from "bun:test";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const OWNER = { email: "owner@example.com", password: "correct horse battery" };

let dir: string;
let origin: string;
let server: Bun.Subprocess | undefined;
let control: string;
let serverLog: string;

async function freePort() {
	const probe = Bun.serve({ port: 0, fetch: () => new Response() });
	const { port } = probe;
	probe.stop(true);
	return port;
}

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "tillia-e2e-"));
	origin = `http://127.0.0.1:${await freePort()}`;
	control = join(dir, "fake-garmin-control.json");
	serverLog = join(dir, "server.log");

	const python = Bun.which("python3");
	if (!python) throw new Error("python3 is needed on PATH");
	const bin = join(dir, "bin");
	await Bun.$`mkdir -p ${bin}`;
	const shim = join(bin, "python3");
	await writeFile(
		shim,
		`#!/bin/sh\nexport PYTHONPATH='${join(import.meta.dir, "../garmin-fake")}'\nexport FAKE_GARMIN_CONTROL='${control}'\nexec '${python}' "$@"\n`,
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
				// Only the syncs this test asks for.
				TILLIA_SYNC_INTERVAL_MINUTES: "0",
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

test("each way Garmin fails is told apart, and a good sync clears it", async () => {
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
	const headers = { "Content-Type": "application/json", origin, cookie };

	const startDate = new Date(Date.now() - 3 * 86_400_000)
		.toISOString()
		.slice(0, 10);
	const connect = await fetch(`${origin}/api/garmin/connect`, {
		method: "POST",
		headers,
		body: JSON.stringify({
			email: "runner@example.com",
			password: "fake",
			startDate,
		}),
	});
	expect(connect.status).toBe(201);

	const db = new Database(join(dir, "sqlite.db"), { readonly: true });
	const job = () =>
		db.query<{ status: string }, []>("select status from jobs").get()?.status;
	for (let i = 0; i < 600 && job() !== "done"; i++) await Bun.sleep(100);
	expect(job()).toBe("done");
	db.close();

	const syncNow = async () => {
		const res = await fetch(`${origin}/api/cron/sync`, {
			method: "POST",
			headers,
		});
		expect(res.status).toBe(200);
		const list = (await (
			await fetch(`${origin}/api/integrations`, { headers })
		).json()) as {
			vendor: string;
			sync: { status: string; error: { kind: string } | null };
		}[];
		const sync = list.find((i) => i.vendor === "garmin")?.sync;
		return [sync?.status, sync?.error?.kind ?? null];
	};

	for (const [mode, kind] of [
		["rate_limit", "temporary"],
		["auth", "reconnect"],
		["get_all_day_stress", "temporary"],
	] as const) {
		await writeFile(control, JSON.stringify({ fail: mode }));
		expect(await syncNow()).toEqual(["failing", kind]);
	}
	await rm(control);
	expect(await syncNow()).toEqual(["ok", null]);
});
