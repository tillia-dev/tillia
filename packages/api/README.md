# @tillia/api

The Bun server (Hono): the API under `/api`, sign-in under `/auth`, the OAuth
server for MCP under `/oauth` and `/.well-known`, the MCP server at `/mcp`, the
periodic sync, and, in the image, the built web app (`STATIC_DIR`). It runs
`packages/garmin` as a child process for Garmin Connect.

This README is for working on the server. Running and configuring Tillia
(every environment variable, sign-in modes, reverse proxies, backups) is in
the docs: `sites/docs`, starting with `configuration.mdx`.

## Layout

| Path | |
| --- | --- |
| `src/index.ts` | Start: config check, database (migrations), owner account, Garmin service, scheduler, `Bun.serve` |
| `src/config.ts` | Every environment variable, validated before the database is opened |
| `src/app.ts` | The Hono app: routes, auth middleware, `/mcp`, static files |
| `src/auth/` | Sessions, local accounts and invites, OIDC client, the OAuth server for MCP, sign-in rate limit |
| `src/routes/` | One file per `/api/<name>` route group |
| `src/mcp/server.ts` | MCP tools and document resources, built per request for the caller (`@modelcontextprotocol/server`: protocol 2026-07-28, 2025 clients served statelessly) |
| `src/lib/` | Domain logic: sync and scheduler, Withings and Garmin clients, documents and the document reader, lab markers, cycle analysis, health flags |
| `src/i18n/` | What the server says to a person, per language: picked by `Accept-Language`, or by `users.locale` for ntfy alerts. MCP and scripts send none and get English |
| `src/db/` | Drizzle schema, connection + migrations |
| `src/utils/crypto.ts` | AES-256-GCM for stored credentials (`v1:<iv>:<tag>:<ciphertext>`) |
| `drizzle/` | Migrations, starting from one baseline |
| `scripts/` | `schema-diff.ts`, `import-garmin-export.ts` (below) |
| `test/` | `bun test`; boots the app against a temporary database, with a fake OIDC provider (`fake-idp.ts`) |

## Who calls what

| Caller | Path | Credential |
| --- | --- | --- |
| The web app | `/api/*`, `/auth/*` | the session cookie: `__Host-tillia_session` (`tillia_session` when `ORIGIN` is http) |
| MCP clients | `/mcp` | `Bearer tillia_at_…` from Tillia's own OAuth server (the 401 names `/.well-known/oauth-protected-resource`): every tool, scoped to the caller |
| API clients (CLI, scripts) | `/api/*` behind sign-in | the same `Bearer tillia_at_…` |
| an MCP gateway holding the OIDC provider's tokens (OIDC mode only) | `/mcp`, `/api/*` | `Bearer <provider JWT>`: verified against the provider's JWKS, `aud` = `ORIGIN`, `sub` of someone who has signed in |
| the browser, signing in | `/auth/login`, `/auth/callback` (OIDC), `POST /auth/login` (local), `/auth/invites/:token` (local) | none yet |
| MCP clients, signing in | `/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`, `POST /oauth/register`, `/oauth/authorize` → the web app's `/consent`, `POST /oauth/token` | none, then the person's session on `/consent` |
| local mode's owner | `/api/members` (list, `POST /invites`, `DELETE /invites/:id`, `DELETE /:id`) | the session cookie, owner only |
| scripts | `POST /api/cron/withings`, `/api/cron/garmin`, `/api/import/whoop` | `Bearer <personal key>`: that member's own integrations |
| Withings, sending the browser back | `GET /api/withings/callback` | the signed `state` and the session cookie of the same member |
| this server, calling out for sync alerts | `POST` to the root of `TILLIA_NTFY_URL` | none; the member's topic is in the JSON body |
| this server, once a day in the image (`src/lib/update-check.ts`) | `GET https://tillia.dev/api/version?v=<version>` | none; nothing but the version is sent, and not even that with `TILLIA_DO_NOT_TRACK=1` |
| this server, once a day in the image if the owner said yes (`src/lib/usage-report.ts`) | `POST https://tillia.dev/api/usage`, and `DELETE` after a no | none; the body carries the hash of a random ID |
| local mode's owner | `/api/instance/usage-report` (`GET` the report and the choice, `PUT` the choice) | the session cookie, owner only |

Each member sees only their own data: every query is scoped to the caller,
and the API's tests hold two members to it. The Garmin service keeps one
Garmin session per member's account.

## Implementation notes

Behaviour that the docs describe from the outside, and where it lives:

- **Guards** (`src/auth/index.ts`): `credentials` lists every way in
  (session cookie, `tillia_at_` token, provider JWT, personal key);
  `requireAuth(accept, { owner })` is a route's guard, and `requireUser`,
  `requireBearer`, `requireOwner`, `requirePersonalKey` and
  `requireUserOrPersonalKey` are the combinations in use. A guard also
  declares its OpenAPI security, so the API reference can't drift from it.
- **API reference** (`src/openapi.ts`): hono-openapi generates it from the
  routes (validators, guards, `describeRoute`). `bun run openapi` writes
  `sites/docs/api-reference/openapi.json`; a test fails when it's stale.
- **Personal keys** (`tillia_sk_…`, `src/lib/api-key.ts`): only the SHA-256 is
  stored (`users.api_key`, schema field `apiKeyHash`), compared in constant
  time. A first sign-in stores a key nobody is shown; `POST /api/me/api-key`
  replaces it and returns the new one once.
- **Sign-in modes** (`src/auth/`): local passwords use `Bun.password`
  (argon2id); OIDC uses `openid-client` (code + PKCE S256 + nonce). Sessions
  and OAuth tokens are random and stored as their SHA-256 (`sessions`,
  `oauth_tokens`). The rate limiter is in memory (`rate-limit.ts`).
- **MCP OAuth server** (`src/auth/oauth.ts`): RFC 9728 / 8414 metadata, RFC 7591
  registration, PKCE S256 only, rotating refresh tokens; `resource` must be
  `ORIGIN` or `ORIGIN/mcp` (else `invalid_target`).
- **MCP tools** (`src/mcp/server.ts`): the profile, sleep, activity, sync and
  records tools call `/api` in-process as the caller, through the typed
  `hc<AppType>` client (`apiAs` in `src/app.ts`), so they get the same scoping
  and validation as the web app; the daily metrics, cycle and flags tools query
  by `user.id`. Each tool declares annotations and an `outputSchema`.
- **Feature flags** (`src/lib/feature-flags.ts`): what a member can try early.
  One row per member and flag in `feature_flags`, set with
  `PUT /api/me/feature-flags/:flag`; `GET /api/me` lists the ones they have on.
  Not the health flags of `/api/flags`.
- **Connections** (`src/lib/remove-integration.ts`): removing an integration
  (or a member) deletes what it brought in, its import jobs and its saved
  Garmin session; a sync running at the time cleans up after itself, and boot
  drops Garmin sessions no integration owns. Connecting again keeps the row
  and data and imports only what is missing (`enqueueCatchUp`).
- **Withings callback** (`src/routes/withings.ts`): when
  `WITHINGS_REDIRECT_URI` is on another host, it redirects to `ORIGIN` first,
  where the session cookie is.
- **Scheduler** (`src/lib/scheduler.ts`, `src/lib/sync.ts`): one run at a time;
  a run still going when the next is due is skipped.
- **Sync status and alerts** (`src/lib/sync-status.ts`, `src/lib/ntfy.ts`):
  `syncAndRecord` stores each sync's outcome on the integration (history
  imports don't). A failure is told once it has lasted `ALERT_AFTER_HOURS`,
  and the recovery once; a message ntfy didn't take is retried at the next
  sync.
- **Garmin service** (`src/lib/garmin/service.ts`): spawns `python3
  packages/garmin/main.py` on 127.0.0.1 with a free port and a fresh
  `GARMIN_ADMIN_KEY`; restarts it with backoff (1 s, doubling, up to a minute);
  stops it on SIGTERM/SIGINT. If `python3` can't import its dependencies,
  `GET /api/garmin/status` says `available: false` and connecting is a 503.
- **Uploads** are capped at 10 MB (`MAX_UPLOAD_BYTES`, `src/lib/documents.ts`). The type comes from the file's first bytes, never its name.

### Documents and lab markers

A document is read in the background, one at a time (`src/lib/documents.ts`):
one Chat Completions call to `AI_BASE_URL` with a strict JSON schema and no
tools, for its full text, kind, title, date, lab and, for a lab report, every
numeric result (`src/lib/document-reader.ts`). PDFs go as an OpenAI `file`
part: `filePart` in `document-reader.ts` is the one place to change for a
server that takes only images. Statuses: `uploaded`, `reading`,
`needs-review`, `done`, `failed`. `POST /documents/:id/retry` re-reads one
(409 while queued or being read, 503 without a reading service); results a
person reviewed are kept, the rest replaced. What a person typed (kind,
title, date, lab, notes) is never overwritten.

The prompt lists the whole catalogue (`key — Name (unit)`, from
`src/lib/markers.ts`), and the model names each result's `marker`: a listed
key, else a short canonical English name, else null. It never converts values
or units; conversion is the code's. A result's marker is the first of:

1. its label matches a catalogue alias (`matchMarker`): authoritative;
2. the model's `marker` is a catalogue key (the unit check below cross-checks it);
3. the model's name is one of the member's own markers: one a person
   confirmed, keyed `x-<slug>` (lowercase, no accents, non-alphanumerics as
   `-`, at most 60 characters);
4. otherwise it is unmapped, and the name is only offered for review as
   `suggestedMarker` ("Track as Lipase"). A name nobody confirmed is never
   trended.

`PATCH /documents/results/:id` with `markerName` (instead of `markerKey`; both
is a 400) maps a result to `x-<slug(name)>`. `markerKey` may be one of the
member's own keys, never another member's. Own markers have no conversions: a
reading counts in the unit it was printed in. An own marker's chart plots the
unit most of the member's accepted readings use (tie: the latest reading's);
the rest are listed as `excluded` by `/labs/markers/:key`. `/labs/catalogue`
lists the catalogue then the caller's own markers (`custom: true`). The boot
re-match (`rematchResults`) only matches the catalogue.

A result is accepted automatically only with a marker, model confidence ≥ 0.85,
a unit that converts to the marker's (any unit for an own marker) and a date;
anything else waits for a person (`needs-review`, also for a lab report with
no results). A flag means only "outside the lab's reference range".

## Database

SQLite through Drizzle. The schema is `src/db/schema.ts`; `bun run db:gen`
writes a migration for a change to it into `drizzle/<timestamp>_<name>/`.
Migrations run when the database is opened (`src/db/index.ts`), before
anything else touches it. Drizzle records each applied one in
`__drizzle_migrations` and runs every folder whose name isn't recorded there.
History starts at one baseline migration, which builds the whole schema: never
edit it, or any migration already released.

`scripts/schema-diff.ts` compares two schemas (tables, columns, indexes,
foreign keys, views, triggers; not column order or the names SQLite gives
UNIQUE indexes). Each side is a database file, opened read-only, or a
migrations folder, applied to an empty in-memory database. It prints what
differs and exits 1, or prints `identical` and exits 0:

```sh
bun scripts/schema-diff.ts /path/to/tillia.db drizzle   # a database against a fresh install
```

## Scripts

- `scripts/schema-diff.ts`: above.
- `scripts/import-garmin-export.ts <export-dir> <fit-dir> <user-id>`: fills a
  member's sleep nights from Garmin's account export, for nights Garmin's API
  no longer details. Nights already stored are left alone. Writes to the
  database `DB_FILE_NAME` names; see the file's header for the export layout.

## Development

From the repository root, `bun run dev` runs this server (`:3010`) and the web
app (`:4000`, which proxies `/api`, `/auth`, `/oauth`, `/mcp` and
`/.well-known` here). Put the server's environment in
`packages/api/.env.local` (gitignored): `ORIGIN=http://localhost:4000`,
`ENCRYPTION_KEY`, `TILLIA_ADMIN_EMAIL` + `TILLIA_ADMIN_PASSWORD`,
`DB_FILE_NAME` (its directory must exist), and `TILLIA_GARMIN=off` without
Python. Not `.env`: `bun test` loads `.env` too, and the tests set their own
environment.

```sh
bun run dev         # this package only
bun run test        # bun test
bun run typecheck
bun run db:gen      # a migration for a schema change
```
