/**
 * The app on :4000 (api :3010) against fake Garmin and Withings, for
 * trying a change in a browser with data in it and no real accounts.
 *
 *   bun packages/e2e/dev.ts           # start; seeds the owner's data on first run
 *   bun packages/e2e/dev.ts --reset   # throw the database away first
 *   bun packages/e2e/dev.ts --update  # as if a newer release were out
 *
 * Everything lives in packages/e2e/.dev (gitignored): the database, the
 * owner's password and the encryption key (kept, so the database stays
 * readable across restarts), and the logs. The environment is passed to the
 * dev server directly; a packages/api/.env.local can't override it, but one
 * that sets TILLIA_OIDC_* would clash with local sign-in.
 *
 * Syncs fail while .dev/fake-garmin-control.json says so (garmin-fake) or
 * .dev/fail-withings (a status, such as 401 or 601) exists. Notifications go
 * to a fake ntfy, which appends them to .dev/ntfy.log.
 */
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { appendFile, chmod, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import pkg from "../../package.json";
import { startNtfyFake } from "./ntfy-fake";
import { startWithingsFake } from "./withings-fake";

const ROOT = join(import.meta.dir, "../..");
const DIR = join(import.meta.dir, ".dev");
const ORIGIN = "http://localhost:4000";
const API = "http://localhost:3010";

if (process.argv.includes("--reset"))
	await rm(DIR, { recursive: true, force: true });
await mkdir(join(DIR, "bin"), { recursive: true });

type Secrets = { email: string; password: string; encryptionKey: string };
const secretsFile = Bun.file(join(DIR, "credentials.json"));
const secrets: Secrets = (await secretsFile.exists())
	? await secretsFile.json()
	: {
			email: "owner@example.com",
			password: randomBytes(9).toString("base64url"),
			encryptionKey: randomBytes(32).toString("hex"),
		};
await Bun.write(secretsFile, JSON.stringify(secrets, null, "\t"));

// service.ts starts `python3 packages/garmin/main.py` with its own env, so
// the fake garminconnect goes in through a python3 found first on PATH.
const python = Bun.which("python3");
if (!python) throw new Error("python3 is needed for the Garmin service");
const shim = join(DIR, "bin", "python3");
await writeFile(
	shim,
	`#!/bin/sh\nexport PYTHONPATH='${join(import.meta.dir, "garmin-fake")}'\nexport FAKE_GARMIN_LOG='${join(DIR, "fake-garmin.log")}'\nexport FAKE_GARMIN_CONTROL='${join(DIR, "fake-garmin-control.json")}'\nexec '${python}' "$@"\n`,
);
await chmod(shim, 0o755);

const dbFile = join(DIR, "tillia.db");
const firstRun = !existsSync(dbFile);
const failWithings = join(DIR, "fail-withings");
const withings = startWithingsFake({
	fail: () =>
		existsSync(failWithings)
			? { status: Number(readFileSync(failWithings, "utf8")) }
			: undefined,
});
const ntfy = startNtfyFake(
	(message) =>
		void appendFile(join(DIR, "ntfy.log"), `${JSON.stringify(message)}\n`),
);

// A development server never checks for updates, so this answers for it: a
// server one release behind, with links that lead somewhere.
const behind =
	process.argv.includes("--update") &&
	Bun.serve({
		port: 0,
		hostname: "127.0.0.1",
		idleTimeout: 0,
		async fetch(req) {
			const { pathname, search } = new URL(req.url);
			const res = await fetch(`${API}${pathname}${search}`, {
				method: req.method,
				headers: req.headers,
				body: req.body,
				redirect: "manual",
				decompress: false,
			});
			if (pathname !== "/api/instance" || !res.ok) return res;
			return Response.json({
				...((await res.json()) as object),
				version: "0.5.1",
				updateCheck: true,
				newVersion: pkg.version,
			});
		},
	});

const dev = Bun.spawn(["bun", "run", "dev"], {
	cwd: ROOT,
	env: {
		...Bun.env,
		PATH: `${join(DIR, "bin")}:${Bun.env.PATH ?? ""}`,
		ORIGIN,
		DB_FILE_NAME: dbFile,
		ENCRYPTION_KEY: secrets.encryptionKey,
		TILLIA_ADMIN_EMAIL: secrets.email,
		TILLIA_ADMIN_PASSWORD: secrets.password,
		WITHINGS_CLIENT_ID: "fake-client",
		WITHINGS_CLIENT_SECRET: "fake-secret",
		WITHINGS_API_URL: withings.url,
		TILLIA_NTFY_URL: ntfy.url,
		...(behind && { TILLIA_API_URL: behind.url.origin }),
	},
	stdout: "inherit",
	stderr: "inherit",
});
const stop = () => {
	dev.kill();
	withings.server.stop(true);
	ntfy.server.stop(true);
	if (behind) behind.stop(true);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

for (let i = 0; ; i++) {
	const up = await fetch(`${API}/health`).catch(() => undefined);
	if (up?.ok) break;
	if (i > 300) {
		stop();
		throw new Error("the api didn't come up on :3010");
	}
	await Bun.sleep(100);
}

if (firstRun) await seed();

console.log(`
tillia dev with fakes
  open     ${ORIGIN}
  sign in  ${secrets.email}, password in ${secretsFile.name}
  data     ${DIR}
`);
await dev.exited;
withings.server.stop(true);
ntfy.server.stop(true);
if (behind) behind.stop(true);

/** The owner connects both fakes; each connection queues its history import. */
async function seed() {
	const login = await fetch(`${API}/auth/login`, {
		method: "POST",
		headers: { "Content-Type": "application/json", origin: ORIGIN },
		body: JSON.stringify({ email: secrets.email, password: secrets.password }),
	});
	if (login.status !== 204) throw new Error(`sign-in: ${login.status}`);
	const cookie =
		login.headers
			.getSetCookie()
			.find((c) => c.startsWith("tillia_session="))
			?.split(";")[0] ?? "";
	const me = (await (
		await fetch(`${API}/auth/me`, { headers: { cookie } })
	).json()) as { id: string };

	// Past onboarding, so the dashboard and Settings open straight away.
	const profile = await fetch(`${API}/api/me`, {
		method: "PATCH",
		headers: { "Content-Type": "application/json", cookie, origin: ORIGIN },
		body: JSON.stringify({
			name: "Dev Owner",
			sex: "female",
			birthDate: "1990-06-15",
			onboarded: true,
		}),
	});
	console.log(`seed: profile ${profile.status}`);

	const garmin = await fetch(`${API}/api/garmin/connect`, {
		method: "POST",
		headers: { "Content-Type": "application/json", cookie, origin: ORIGIN },
		body: JSON.stringify({ email: "fake@example.com", password: "fake" }),
	});
	console.log(`seed: garmin connect ${garmin.status}`);

	// The browser's way back from Withings: a code, and the state /connect
	// would have signed for this member.
	const initiated = `${me.id}:${Date.now()}`;
	const signature = createHmac("sha256", secrets.encryptionKey)
		.update(`withings-state:${initiated}`)
		.digest("base64url");
	const callback = await fetch(
		`${API}/api/withings/callback?code=fake-code&state=${initiated}:${signature}`,
		// Only the member who started a connection may finish it.
		{ headers: { cookie }, redirect: "manual" },
	);
	console.log(`seed: withings callback ${callback.status}`);
}
