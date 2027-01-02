/**
 * The server migrates its database when it starts. A start that fails on a
 * missing variable must fail before that, so a bad deploy can be rolled back
 * onto the database exactly as it was.
 */

import { Database } from "bun:sqlite";
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const env = {
	ORIGIN: "https://tillia.test",
	TILLIA_ADMIN_EMAIL: "owner@example.com",
	TILLIA_ADMIN_PASSWORD: "a-long-owner-password",
	ENCRYPTION_KEY:
		"3f9a1c0e7b2d4f6a8c1e3b5d7f9a2c4e6b8d0f1a3c5e7b9d2f4a6c8e0b1d3f5a",
};

let dir: string;
let file: string;

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "tillia-start-test-"));
	file = join(dir, "sqlite.db");
	// A database from before the migrations, which a start would change.
	const db = new Database(file);
	db.run("create table kept (id text)");
	db.close();
});

afterAll(() => rm(dir, { recursive: true, force: true }));

/** Starts the server with `change` applied to a good environment. */
async function start(change: (vars: Record<string, string>) => void) {
	const vars: Record<string, string> = {
		...env,
		DB_FILE_NAME: file,
		PATH: Bun.env.PATH ?? "",
		PORT: "0",
	};
	change(vars);
	const server = Bun.spawn(
		[process.execPath, join(import.meta.dir, "../src/index.ts")],
		// Not this package's directory: Bun would load a .env found there.
		// A server that did start is killed rather than left running.
		{ cwd: dir, env: vars, stdout: "pipe", stderr: "pipe", timeout: 4000 },
	);
	return {
		code: await server.exited,
		stderr: await new Response(server.stderr).text(),
	};
}

for (const missing of [...Object.keys(env), "DB_FILE_NAME"]) {
	test(`without ${missing}: exits non-zero, the database untouched`, async () => {
		const before = await Bun.file(file).bytes();
		const { code, stderr } = await start((vars) => delete vars[missing]);
		expect(code).not.toBe(0);
		expect(stderr).toContain(missing);
		expect(await Bun.file(file).bytes()).toEqual(before);
		expect(await readdir(dir)).toEqual(["sqlite.db"]);
	});
}

// The key is all that stands between a copy of the database and every
// member's Garmin password: a guessable one is refused before anything is
// stored under it, with the command that makes a good one.
for (const [what, key] of [
	["a passphrase", "test-encryption-key-test-encryption"],
	["too short", "3f9a1c0e7b2d4f6a8c1e3b5d7f9a2c4e"],
	["not hex", "z".repeat(64)],
	["one repeated digit", "0".repeat(64)],
	["a pattern", "ab".repeat(32)],
]) {
	test(`ENCRYPTION_KEY ${what}: exits non-zero, saying how to make one`, async () => {
		const before = await Bun.file(file).bytes();
		const { code, stderr } = await start((vars) => {
			vars.ENCRYPTION_KEY = key as string;
		});
		expect(code).not.toBe(0);
		expect(stderr).toContain("ENCRYPTION_KEY");
		expect(stderr).toContain("openssl rand -hex 32");
		expect(await Bun.file(file).bytes()).toEqual(before);
	});
}

// Sign-in is one mode or the other: a half-configured or doubly-configured
// install would let people in some way the admin didn't mean, so it stops,
// saying which variables to keep.
const OIDC = {
	TILLIA_OIDC_ISSUER: "https://id.example.com",
	TILLIA_OIDC_CLIENT_ID: "tillia",
	TILLIA_OIDC_CLIENT_SECRET: "secret",
};
for (const [what, change, says] of [
	[
		"both local and OIDC set",
		(v: Record<string, string>) => Object.assign(v, OIDC),
		"not both",
	],
	[
		"neither set",
		(v: Record<string, string>) => {
			delete v.TILLIA_ADMIN_EMAIL;
			delete v.TILLIA_ADMIN_PASSWORD;
		},
		"No sign-in configured",
	],
	[
		"OIDC without its secret",
		(v: Record<string, string>) => {
			delete v.TILLIA_ADMIN_EMAIL;
			delete v.TILLIA_ADMIN_PASSWORD;
			Object.assign(v, { ...OIDC, TILLIA_OIDC_CLIENT_SECRET: "" });
		},
		"TILLIA_OIDC_CLIENT_SECRET",
	],
	[
		"a short owner password",
		(v: Record<string, string>) => {
			v.TILLIA_ADMIN_PASSWORD = "short";
		},
		"TILLIA_ADMIN_PASSWORD must be at least",
	],
] as const) {
	test(`sign-in ${what}: exits non-zero, the database untouched`, async () => {
		const before = await Bun.file(file).bytes();
		const { code, stderr } = await start(change);
		expect(code).not.toBe(0);
		expect(stderr).toContain(says);
		expect(await Bun.file(file).bytes()).toEqual(before);
	});
}

// A notification server given with a path or without a scheme would send
// members' topics somewhere the admin didn't mean.
for (const value of ["ntfy.example.com", "https://ntfy.example.com/alerts"]) {
	test(`TILLIA_NTFY_URL=${value}: exits non-zero, the database untouched`, async () => {
		const before = await Bun.file(file).bytes();
		const { code, stderr } = await start((vars) => {
			vars.TILLIA_NTFY_URL = value;
		});
		expect(code).not.toBe(0);
		expect(stderr).toContain("TILLIA_NTFY_URL must be");
		expect(await Bun.file(file).bytes()).toEqual(before);
	});
}

// A session length of 0 or "30m" would sign everyone out at once, or silently
// fall back: either way the start stops and says what it wants.
for (const value of ["0", "-5", "30m"]) {
	test(`TILLIA_SESSION_TTL=${value}: exits non-zero, the database untouched`, async () => {
		const before = await Bun.file(file).bytes();
		const { code, stderr } = await start((vars) => {
			vars.TILLIA_SESSION_TTL = value;
		});
		expect(code).not.toBe(0);
		expect(stderr).toContain("TILLIA_SESSION_TTL must be a number of minutes");
		expect(await Bun.file(file).bytes()).toEqual(before);
	});
}

// "false" from someone who doesn't want the version check must not leave it
// running: whoever turns it off has to be able to trust that it's off.
for (const value of ["false", "0", "no"]) {
	test(`TILLIA_UPDATE_CHECK=${value}: exits non-zero, the database untouched`, async () => {
		const before = await Bun.file(file).bytes();
		const { code, stderr } = await start((vars) => {
			vars.TILLIA_UPDATE_CHECK = value;
		});
		expect(code).not.toBe(0);
		expect(stderr).toContain("TILLIA_UPDATE_CHECK must be on or off");
		expect(await Bun.file(file).bytes()).toEqual(before);
	});
}

// The same goes for TILLIA_DO_NOT_TRACK: "true" must not quietly mean no.
for (const value of ["true", "yes", "on"]) {
	test(`TILLIA_DO_NOT_TRACK=${value}: exits non-zero, the database untouched`, async () => {
		const before = await Bun.file(file).bytes();
		const { code, stderr } = await start((vars) => {
			vars.TILLIA_DO_NOT_TRACK = value;
		});
		expect(code).not.toBe(0);
		expect(stderr).toContain("TILLIA_DO_NOT_TRACK must be 1 or 0");
		expect(await Bun.file(file).bytes()).toEqual(before);
	});
}
