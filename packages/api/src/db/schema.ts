import { defineRelations } from "drizzle-orm";
import {
	index,
	integer,
	primaryKey,
	real,
	sqliteTable,
	text,
	unique,
} from "drizzle-orm/sqlite-core";
import { locales } from "../i18n/locales";
import { featureFlagKeys } from "../lib/feature-flags";
import { garminKeys } from "../lib/garmin/constants";
import type {
	ActivityLap,
	ActivityMetrics,
	ActivityRoutePoint,
	ActivitySeries,
	ActivityWeather,
	ActivityZone,
	ExerciseSet,
	SleepHeartRate,
	SleepStage,
	SleepTotals,
} from "../lib/garmin/types";
import { whoopKeys } from "../lib/whoop/constants";
import { withingsKeys } from "../lib/withings/constants";
import { id } from "../utils/id";

export const users = sqliteTable("users", {
	id: text("id")
		.primaryKey()
		.$defaultFn(() => id()),

	name: text("name").notNull(),
	email: text("email").notNull(),
	password: text("password").notNull(),
	apiKeyHash: text("api_key").notNull(),

	// For ranges that depend on them (body fat %); the user sets both on the
	// profile page. Birth date as YYYY-MM-DD.
	sex: text({ enum: ["male", "female"] }),
	birthDate: text("birth_date"),

	// The language they chose (i18n/locales.ts). Null until they do: the web app
	// follows the browser.
	locale: text({ enum: locales }),

	// When the member finished (or skipped) first-run onboarding; null sends
	// them there. Members who had data before onboarding existed count as done.
	onboardedAt: integer("onboarded_at", { mode: "timestamp" }),

	// Where sync alerts go (lib/sync-status.ts), encrypted: whoever knows an
	// ntfy topic can read it.
	ntfyTopic: text("ntfy_topic"),

	createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(
		() => new Date(),
	),
});

/**
 * What a member switched on or off for themselves in Settings, Experimental
 * (lib/feature-flags.ts). No row: they never touched it, so the default (off).
 */
export const featureFlags = sqliteTable(
	"feature_flags",
	{
		userId: text("user_id").notNull(),
		flag: text({ enum: featureFlagKeys }).notNull(),
		enabled: integer({ mode: "boolean" }).notNull(),
		updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
	},
	(t) => [primaryKey({ columns: [t.userId, t.flag] })],
);

export const integrations = sqliteTable("integrations", {
	id: text("id")
		.primaryKey()
		.$defaultFn(() => id()),

	// A `whoop` row holds no credentials: WHOOP data arrives as an uploaded
	// export, and the row is what its observations and nights hang off. A
	// `manual` row is the same for what the member types in (onboarding's
	// weight and height); it is never listed as an integration.
	vendor: text({ enum: ["withings", "garmin", "whoop", "manual"] }).notNull(),
	accessToken: text("access_token"),
	refreshToken: text("refresh_token"),
	externalUserId: text("external_user_id"),
	scope: text("scope"),
	expiresAt: integer("expires_at", { mode: "timestamp" }),

	garminEmail: text("garmin_email"),
	garminPassword: text("garmin_password"),

	// How the syncs are going (lib/sync-status.ts). `syncFailingSince` is the
	// first failure since the last success, `syncAlertedAt` when the member
	// was told about it.
	lastSyncAttemptAt: integer("last_sync_attempt_at", { mode: "timestamp" }),
	lastSyncSuccessAt: integer("last_sync_success_at", { mode: "timestamp" }),
	syncFailingSince: integer("sync_failing_since", { mode: "timestamp" }),
	syncAlertedAt: integer("sync_alerted_at", { mode: "timestamp" }),
	syncError: text("sync_error", {
		enum: [
			"sign_in",
			"rate_limited",
			"unavailable",
			"incomplete",
			"not_set_up",
			"unexpected",
		],
	}),

	// Null marks a Garmin connection made before Tillia asked for every sport
	// (only runs and strength were read): the next sync reads the whole
	// activity list once and sets it. A new connection's history import already
	// covers every sport, so it starts set.
	activitiesBackfilledAt: integer("activities_backfilled_at", {
		mode: "timestamp",
	}).$defaultFn(() => new Date()),

	userId: text("user_id").notNull(),
	createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(
		() => new Date(),
	),
});

/**
 * Background work, run one at a time in-process (lib/jobs.ts): today the
 * history import of Garmin and Withings, newest month first. A row survives a
 * restart, and an import the restart interrupted resumes from its cursor.
 */
export const jobs = sqliteTable(
	"jobs",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => id()),

		kind: text({ enum: ["import"] }).notNull(),
		status: text({ enum: ["queued", "running", "done", "failed"] })
			.notNull()
			.default("queued"),
		// A floor: the import stops at this day's month, YYYY-MM-DD. Null walks
		// back until 12 months in a row bring nothing.
		startDate: text("start_date"),
		// The next month to import, YYYY-MM; null before the first (this month).
		// Saved after every month, so it is also what a restart resumes from.
		cursor: text("cursor"),
		// Months in a row, up to the cursor, that brought no data.
		emptyMonths: integer("empty_months").notNull().default(0),
		// Observations and activities stored so far.
		imported: integer("imported").notNull().default(0),
		error: text("error"),

		userId: text("user_id").notNull(),
		integrationId: text("integration_id").notNull(),
		createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(
			() => new Date(),
		),
		finishedAt: integer("finished_at", { mode: "timestamp" }),
	},
	(t) => [index("idx_jobs_status").on(t.status, t.createdAt)],
);

export const observations = sqliteTable(
	"observations",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => id()),

		source: text({
			enum: ["withings", "garmin", "whoop", "manual"],
		}).notNull(),
		type: text({
			enum: [...withingsKeys, ...garminKeys, ...whoopKeys],
		}).notNull(),
		label: text("label").notNull(),
		unit: text(),
		value: real("value").notNull(),
		observedAt: integer("observed_at", { mode: "timestamp" }).notNull(),

		userId: text("user_id").notNull(),
		integrationId: text("integration_id").notNull(),
		createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(
			() => new Date(),
		),
	},
	(t) => [
		index("idx_date_source_type").on(t.userId, t.observedAt, t.source, t.type),
		unique().on(t.userId, t.observedAt, t.type, t.source),
	],
);

// Activities don't fit the observations table: an observation is one scalar
// at one instant, whereas an activity is a record with a dozen correlated
// metrics. Summaries live here; the heavy per-point blobs live in
// activityDetails so listing activities never has to read them.
//
// Only the fields the list and the monthly chart aggregate in SQL are
// columns. The rest of Garmin's metrics differ per sport - a strength
// session has sets and reps and no pace, a run has running dynamics and no
// sets - so they live in `metrics` as a union discriminated on `kind`,
// rather than as a wide table of columns that are null for most rows.
export const activities = sqliteTable(
	"activities",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => id()),

		garminActivityId: text("garmin_activity_id").notNull(),
		name: text("name"),
		// Garmin's verbatim key (running, trail_running, treadmill_running,
		// strength_training). `metrics.kind` folds the running variants
		// together; this keeps the distinction.
		typeKey: text("type_key").notNull(),

		// Garmin reports both; local is what the user ran "at 7:13 AM", GMT is
		// what we sort and range-query on.
		startTimeLocal: integer("start_time_local", {
			mode: "timestamp",
		}).notNull(),
		startTimeGmt: integer("start_time_gmt", { mode: "timestamp" }).notNull(),

		distanceM: real("distance_m"),
		durationS: real("duration_s"),

		metrics: text("metrics", { mode: "json" }).$type<ActivityMetrics>(),

		userId: text("user_id").notNull(),
		integrationId: text("integration_id").notNull(),
		createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(
			() => new Date(),
		),
	},
	(t) => [
		index("idx_activities_user_start").on(t.userId, t.startTimeGmt),
		index("idx_activities_user_type_start").on(
			t.userId,
			t.typeKey,
			t.startTimeGmt,
		),
		unique().on(t.userId, t.garminActivityId),
	],
);

// Fetched lazily on first view rather than during backfill: each row costs
// three upstream Garmin calls, which across a full history would be thousands
// of sequential requests through a single-threaded service.
export const activityDetails = sqliteTable("activity_details", {
	activityId: text("activity_id").primaryKey(),

	// Bumped when the shape of what we fetch changes, so rows cached under an
	// older shape refetch on next view instead of rendering half a page.
	version: integer("version").notNull().default(1),

	pointCount: integer("point_count"),
	route: text("route", { mode: "json" }).$type<ActivityRoutePoint[]>(),
	series: text("series", { mode: "json" }).$type<ActivitySeries>(),
	splits: text("splits", { mode: "json" }).$type<ActivityLap[]>(),
	weather: text("weather", { mode: "json" }).$type<ActivityWeather>(),
	hrZones: text("hr_zones", { mode: "json" }).$type<ActivityZone[]>(),
	powerZones: text("power_zones", { mode: "json" }).$type<ActivityZone[]>(),
	exerciseSets: text("exercise_sets", { mode: "json" }).$type<ExerciseSet[]>(),

	fetchedAt: integer("fetched_at", { mode: "timestamp" }).$defaultFn(
		() => new Date(),
	),
});

// One row per night, from the hourly sync onwards (nights before it aren't
// backfilled). The totals stay in observations for the trends; this holds the
// night's shape, for the hypnogram.
export const sleepNights = sqliteTable(
	"sleep_nights",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => id()),

		// Garmin's calendar date: the day the sleeper woke up.
		date: text("date").notNull(),
		startGmt: integer("start_gmt", { mode: "timestamp_ms" }).notNull(),
		endGmt: integer("end_gmt", { mode: "timestamp_ms" }).notNull(),
		// Where the sleeper was that night, so bedtime reads in their time.
		localOffsetMs: integer("local_offset_ms").notNull(),

		score: integer("score"),
		quality: text("quality"),
		stages: text("stages", { mode: "json" }).$type<SleepStage[]>().notNull(),
		// Seconds per stage, for a night known only by its totals (a WHOOP
		// export has no timeline): its stages are empty. Null when the stages
		// are there to add up.
		totals: text("totals", { mode: "json" }).$type<SleepTotals>(),
		heartRate: text("heart_rate", { mode: "json" }).$type<SleepHeartRate[]>(),

		userId: text("user_id").notNull(),
		integrationId: text("integration_id").notNull(),
		fetchedAt: integer("fetched_at", { mode: "timestamp" }).$defaultFn(
			() => new Date(),
		),
	},
	(t) => [unique().on(t.userId, t.date)],
);

// Menstrual cycle tracking, one row per member per day, logged by hand (the
// web app's Cycle page, or an agent through MCP). Every field is optional: a
// morning may bring only a temperature, a later message only the flow.
export const cycleDays = sqliteTable(
	"cycle_days",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => id()),

		// The member's own calendar day, YYYY-MM-DD.
		date: text("date").notNull(),
		// Oral basal body temperature on waking, °C.
		temperatureC: real("temperature_c"),
		flow: text({ enum: ["none", "spotting", "light", "medium", "heavy"] }),
		mucus: text({ enum: ["dry", "sticky", "creamy", "watery", "eggwhite"] }),
		lhTest: text("lh_test", { enum: ["negative", "positive"] }),
		notes: text("notes"),

		userId: text("user_id").notNull(),
		updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(
			() => new Date(),
		),
	},
	(t) => [unique().on(t.userId, t.date)],
);

// Records: documents a member uploads (lab reports, prescriptions, letters),
// read by a model in the background (src/lib/documents.ts). The file is on
// disk under the data directory; the row holds what was read off it. What a
// person typed (kind, title, date, notes, lab) wins over what the model read.
export const documents = sqliteTable(
	"documents",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => id()),

		userId: text("user_id").notNull(),
		kind: text({
			enum: [
				"lab",
				"prescription",
				"letter",
				"vaccination",
				"imaging",
				"other",
			],
		}),
		title: text("title"),
		// YYYY-MM-DD, as printed on the document.
		documentDate: text("document_date"),
		notes: text("notes"),
		labName: text("lab_name"),

		// The uploaded name, for display only: never part of a path.
		filename: text("filename").notNull(),
		mime: text({
			enum: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
		}).notNull(),
		size: integer("size").notNull(),
		sha256: text("sha256").notNull(),
		// Relative to the data directory.
		filePath: text("file_path").notNull(),

		status: text({
			enum: ["uploaded", "reading", "needs-review", "done", "failed"],
		}).notNull(),
		error: text("error"),
		ocrText: text("ocr_text"),
		model: text("model"),
		readAt: integer("read_at", { mode: "timestamp" }),

		createdAt: integer("created_at", { mode: "timestamp" })
			.notNull()
			.$defaultFn(() => new Date()),
	},
	(t) => [
		unique().on(t.userId, t.sha256),
		index("idx_documents_user_date").on(t.userId, t.documentDate, t.createdAt),
	],
);

// One measured value read off a lab report. `markerKey` is the catalogue
// marker (src/lib/markers.ts) it was matched to, null until someone maps it.
// Only `accepted` results are plotted; `reviewedAt` is set once a person has
// touched a result (edited, accepted or rejected it), and a re-read of the
// document never replaces those.
export const labResults = sqliteTable(
	"lab_results",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => id()),

		documentId: text("document_id").notNull(),
		userId: text("user_id").notNull(),
		markerKey: text("marker_key"),
		// The reader's name for an analyte not in the catalogue, offered for a
		// person to confirm; never a trend line on its own.
		suggestedMarker: text("suggested_marker"),
		// A member's own marker's name (markerKey `x-…`), on the results mapped to it.
		markerName: text("marker_name"),
		// As printed.
		label: text("label").notNull(),
		value: real("value").notNull(),
		unit: text("unit"),
		refLow: real("ref_low"),
		refHigh: real("ref_high"),
		// As the reader reported the lab marking it.
		flag: text({ enum: ["low", "high", "normal"] }),
		// YYYY-MM-DD, the sample's date.
		collectedAt: text("collected_at"),
		confidence: real("confidence").notNull(),
		status: text({ enum: ["pending", "accepted", "rejected"] }).notNull(),
		reviewedAt: integer("reviewed_at", { mode: "timestamp" }),

		createdAt: integer("created_at", { mode: "timestamp" })
			.notNull()
			.$defaultFn(() => new Date()),
	},
	(t) => [
		index("idx_lab_results_user_marker_date").on(
			t.userId,
			t.markerKey,
			t.collectedAt,
		),
		index("idx_lab_results_document").on(t.documentId),
	],
);

// Sign-in (src/auth). Every secret here is stored as its SHA-256 only (the
// row id), so a copy of the database can't be replayed as a session, an
// invite or a token.

/** A signed-in browser; the id is the hash of the session cookie's value. */
export const sessions = sqliteTable(
	"sessions",
	{
		id: text("id").primaryKey(),
		userId: text("user_id").notNull(),
		createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
		expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
	},
	(t) => [index("idx_sessions_user").on(t.userId)],
);

/**
 * Local mode: a link the owner made for one person (`email`) to set a
 * password. The id is the hash of the link's token; it works once, until
 * `expiresAt`.
 */
export const invites = sqliteTable("invites", {
	id: text("id").primaryKey(),
	email: text("email").notNull(),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
	expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
	usedAt: integer("used_at", { mode: "timestamp" }),
});

/** An MCP client, registered by itself (RFC 7591). */
export const oauthClients = sqliteTable("oauth_clients", {
	id: text("id").primaryKey(),
	// Only for clients that asked for a secret; public clients have none.
	secretHash: text("secret_hash"),
	redirectUris: text("redirect_uris", { mode: "json" })
		.$type<string[]>()
		.notNull(),
	// What it registered with, as the registration answered it.
	metadata: text("metadata", { mode: "json" })
		.$type<Record<string, unknown>>()
		.notNull(),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** An authorization code, spent by its first exchange. */
export const oauthCodes = sqliteTable("oauth_codes", {
	id: text("id").primaryKey(),
	clientId: text("client_id").notNull(),
	userId: text("user_id").notNull(),
	redirectUri: text("redirect_uri").notNull(),
	codeChallenge: text("code_challenge").notNull(),
	scope: text("scope").notNull(),
	resource: text("resource").notNull(),
	expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
});

/** Access and refresh tokens tillia issued to MCP clients. */
export const oauthTokens = sqliteTable(
	"oauth_tokens",
	{
		id: text("id").primaryKey(),
		kind: text({ enum: ["access", "refresh"] }).notNull(),
		clientId: text("client_id").notNull(),
		userId: text("user_id").notNull(),
		scope: text("scope").notNull(),
		resource: text("resource").notNull(),
		expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
	},
	(t) => [index("idx_oauth_tokens_user").on(t.userId)],
);

export const relations = defineRelations(
	{ users, integrations, observations },
	(r) => ({
		users: {
			integrations: r.many.integrations({
				from: r.users.id,
				to: r.integrations.userId,
				alias: "user_integrations",
			}),
			observations: r.many.observations({
				from: r.users.id,
				to: r.observations.userId,
				alias: "user_observations",
			}),
		},
		integrations: {
			observations: r.many.observations({
				from: r.integrations.userId,
				to: r.observations.id,
				alias: "integration_observations",
			}),
		},
	}),
);
