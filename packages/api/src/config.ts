import { dirname } from "node:path";

function required(name: string) {
	const value = Bun.env[name];
	if (!value) throw new Error(`${name} environment variable is not set`);
	return value;
}

export const port = Number(Bun.env.PORT ?? 3010);

/**
 * Where people use tillia (e.g. https://tillia.example.com): pages, /api,
 * /auth, /mcp. A bare origin, http or https: it is the session cookie's
 * scope, the OAuth issuer and the audience of every access token.
 */
export const origin = originFrom(
	"ORIGIN",
	required("ORIGIN"),
	"https://tillia.example.com",
);

function originFrom(name: string, value: string, example: string) {
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw new Error(`${name} must be a URL like ${example}, got ${value}`);
	}
	if (
		(url.protocol !== "https:" && url.protocol !== "http:") ||
		url.origin !== value.replace(/\/$/, "")
	)
		throw new Error(
			`${name} must be a bare http(s) origin (no path), like ${example}, got ${value}`,
		);
	return url.origin;
}

/** Shortest password tillia accepts, the owner's and every invitee's. */
export const MIN_PASSWORD = 10;

/**
 * Who signs people in, chosen by which variables are set: exactly one mode.
 * - local: tillia's own accounts. The owner is TILLIA_ADMIN_EMAIL, created
 *   (or given TILLIA_ADMIN_PASSWORD again, if it changed) at every start;
 *   the owner invites everyone else.
 * - oidc: any OpenID Connect provider (Authelia, Keycloak, Authentik, …). The
 *   provider decides who may sign in; a first sign-in makes the `users` row,
 *   its id the provider's `sub`.
 */
export type AuthMode =
	| { kind: "local"; adminEmail: string; adminPassword: string }
	| {
			kind: "oidc";
			issuer: string;
			clientId: string;
			clientSecret: string;
			scopes: string;
			/** Shown on the sign-in button: "Continue with <name>". */
			name: string;
	  };

const LOCAL = ["TILLIA_ADMIN_EMAIL", "TILLIA_ADMIN_PASSWORD"];
const OIDC = [
	"TILLIA_OIDC_ISSUER",
	"TILLIA_OIDC_CLIENT_ID",
	"TILLIA_OIDC_CLIENT_SECRET",
];

function authModeFrom(env: Record<string, string | undefined>): AuthMode {
	const set = (names: string[]) => names.filter((n) => env[n]);
	const local = set(LOCAL);
	const oidc = set([...OIDC, "TILLIA_OIDC_SCOPES", "TILLIA_OIDC_NAME"]);
	if (local.length > 0 && oidc.length > 0)
		throw new Error(
			`Sign-in is either local or OIDC, not both: ${[...local, ...oidc].join(", ")} are all set. ` +
				`Keep ${LOCAL.join(" + ")} (tillia's own accounts) or ${OIDC.join(" + ")} (an OpenID Connect provider).`,
		);
	if (local.length === 0 && oidc.length === 0)
		throw new Error(
			`No sign-in configured: set ${LOCAL.join(" + ")} for tillia's own accounts, ` +
				`or ${OIDC.join(" + ")} for an OpenID Connect provider.`,
		);
	const missing = (names: string[]) => {
		const absent = names.filter((n) => !env[n]);
		if (absent.length > 0)
			throw new Error(`${absent.join(", ")} environment variable is not set`);
	};
	if (local.length > 0) {
		missing(LOCAL);
		const adminEmail = (env.TILLIA_ADMIN_EMAIL ?? "").trim().toLowerCase();
		const adminPassword = env.TILLIA_ADMIN_PASSWORD ?? "";
		if (!/^[^\s@]+@[^\s@]+$/.test(adminEmail))
			throw new Error(
				`TILLIA_ADMIN_EMAIL is not an email address: ${adminEmail}`,
			);
		if (adminPassword.length < MIN_PASSWORD)
			throw new Error(
				`TILLIA_ADMIN_PASSWORD must be at least ${MIN_PASSWORD} characters`,
			);
		return { kind: "local", adminEmail, adminPassword };
	}
	missing(OIDC);
	return {
		kind: "oidc",
		issuer: env.TILLIA_OIDC_ISSUER ?? "",
		clientId: env.TILLIA_OIDC_CLIENT_ID ?? "",
		clientSecret: env.TILLIA_OIDC_CLIENT_SECRET ?? "",
		scopes: env.TILLIA_OIDC_SCOPES || "openid profile email",
		name: env.TILLIA_OIDC_NAME || "SSO",
	};
}

export const authMode = authModeFrom(Bun.env);

/**
 * Must be exactly what is registered with Withings. Defaults to this origin's
 * /api/withings/callback; set it when the registered URL is another host that
 * proxies to this server.
 */
export const withingsRedirectUri =
	Bun.env.WITHINGS_REDIRECT_URI ?? `${origin}/api/withings/callback`;

/**
 * Withings' API. Set it only to point the server at a stand-in (a test
 * double); the default is the real one.
 */
export const withingsApiUrl = (
	Bun.env.WITHINGS_API_URL || "https://wbsapi.withings.net"
).replace(/\/+$/, "");

/**
 * The ntfy server sync alerts are sent through (lib/ntfy.ts). Unset,
 * notifications are off: no default, so nothing leaves for a public server
 * nobody chose.
 */
export const ntfyUrl = Bun.env.TILLIA_NTFY_URL
	? originFrom(
			"TILLIA_NTFY_URL",
			Bun.env.TILLIA_NTFY_URL,
			"https://ntfy.example.com",
		)
	: undefined;

/**
 * The SQLite file. db/index.ts opens and migrates it on import, after this
 * module has checked every variable: a start that fails on its config leaves
 * the database as it was.
 */
export const dbFile = required("DB_FILE_NAME");

/**
 * Beside the database: uploaded documents live in
 * `<dataDir>/documents/<userId>/<id>.<ext>`, so a backup of the volume has both.
 */
export const dataDir = dirname(dbFile);

/**
 * What reads uploaded documents: any OpenAI-compatible Chat Completions
 * endpoint (an AI gateway, or a self-hoster's own). Optional: unset, uploads
 * are kept and read once one is configured (at the next start).
 */
export const aiBaseUrl = Bun.env.AI_BASE_URL || undefined;
export const aiToken = Bun.env.AI_TOKEN ?? "";
export const aiModel = Bun.env.AI_MODEL || "claude-opus-5-5";

const MAKE_A_KEY = "make one with `openssl rand -hex 32`";

/**
 * 32 random bytes as 64 hex characters. A key that can be guessed would give
 * away every member's Garmin password and Withings tokens with a copy of the
 * database, so anything else stops the start, before the database is opened.
 */
function keyFrom(name: string, value: string | undefined) {
	if (!value)
		throw new Error(`${name} environment variable is not set: ${MAKE_A_KEY}`);
	if (!/^[0-9a-f]{64}$/i.test(value))
		throw new Error(
			`${name} must be 64 hex characters (32 bytes): ${MAKE_A_KEY}`,
		);
	// Random hex uses (nearly) all 16 digits; "000…" or "abab…" isn't random.
	if (new Set(value.toLowerCase()).size < 8)
		throw new Error(`${name} looks typed, not random: ${MAKE_A_KEY}`);
	return value;
}

/**
 * Encrypts the stored Garmin credentials and Withings tokens (utils/crypto.ts)
 * and signs Withings' OAuth state.
 */
export const encryptionKey = keyFrom("ENCRYPTION_KEY", Bun.env.ENCRYPTION_KEY);

/** The built web app; unset in development, where Vite serves it. */
export const staticDir = Bun.env.STATIC_DIR;

/**
 * How often every member's integrations sync, in minutes (lib/scheduler.ts);
 * 0 turns the periodic sync off. Default 60.
 */
export const syncIntervalMinutes = syncIntervalFrom(
	Bun.env.TILLIA_SYNC_INTERVAL_MINUTES,
);

function syncIntervalFrom(value: string | undefined) {
	if (value === undefined || value === "") return 60;
	const minutes = Number(value);
	if (!Number.isFinite(minutes) || minutes < 0)
		throw new Error(
			`TILLIA_SYNC_INTERVAL_MINUTES must be a number of minutes (0 turns the sync off), got ${value}`,
		);
	return minutes;
}

/**
 * How long a browser session lasts without use, in minutes (auth/session.ts):
 * it is renewed when used in its second half. Default 30.
 */
export const sessionTtlMinutes = sessionTtlFrom(Bun.env.TILLIA_SESSION_TTL);

function sessionTtlFrom(value: string | undefined) {
	if (value === undefined || value === "") return 30;
	const minutes = Number(value);
	if (!Number.isFinite(minutes) || minutes <= 0)
		throw new Error(
			`TILLIA_SESSION_TTL must be a number of minutes above 0, got ${value}`,
		);
	return minutes;
}

/**
 * The daily version check (lib/update-check.ts). The image sets NODE_ENV: a
 * development server or a test run neither asks nor counts.
 */
export const updateCheck =
	updateCheckFrom(Bun.env.TILLIA_UPDATE_CHECK) &&
	Bun.env.NODE_ENV === "production";

// Someone who writes "false" means off, and must not find out later that the
// server kept asking: anything but on or off stops the start.
function updateCheckFrom(value: string | undefined) {
	if (value === undefined || value === "" || value === "on") return true;
	if (value === "off") return false;
	throw new Error(`TILLIA_UPDATE_CHECK must be on or off, got ${value}`);
}

/**
 * Nothing this server sends may count towards tillia.dev's numbers: no usage
 * report (lib/usage-report.ts), and an update check that doesn't say its
 * version, which is what tillia.dev counts.
 */
export const doNotTrack = doNotTrackFrom(Bun.env.TILLIA_DO_NOT_TRACK);

// As above: a value that isn't understood stops the start.
function doNotTrackFrom(value: string | undefined) {
	if (value === undefined || value === "" || value === "0") return false;
	if (value === "1") return true;
	throw new Error(`TILLIA_DO_NOT_TRACK must be 1 or 0, got ${value}`);
}
