# Agent guidelines for Tillia

Self-hosted health data: a Bun server (API, sign-in, MCP, sync), a React PWA,
a Python Garmin service, a docs site. Multi-user, and the data is people's
health records: treat member scoping and secrets as the first constraint on
every change.

## Layout

`packages/` is the product: what ships in the Docker image. `sites/` is the
project's public sites (the docs and the landing page), hosted on their
own and never part of the image or a release.

| Path | What |
| --- | --- |
| `packages/api` | Bun + Hono server. `src/config.ts` env, `src/app.ts` routes, `src/auth/` sign-in + OAuth server, `src/mcp/server.ts` tools, `src/lib/` domain logic, `src/db/` Drizzle schema, `drizzle/` migrations, `test/` |
| `packages/web` | React 19 + TanStack Router/Query + Vite PWA. `src/routes/` file routes, `src/lib/hono.ts` typed client, `src/components/ui/` vendored shadcn |
| `packages/garmin` | Python `http.server` service over `garminconnect` (unofficial) |
| `sites/docs` | Mintlify docs (`docs.json`, `*.mdx`, `logo/`); Mintlify builds and hosts them |
| `sites/landing` | tillia.dev: a static Vite+ page on a Cloudflare Worker, plus the agent guide `public/setup.md` and `public/llms.txt` |

Read the package READMEs (`packages/api/README.md` has the who-calls-what
table) before changing auth, sync or documents.

## Commands

```bash
bun install                    # root; one lockfile for the workspace
bun run dev                    # api :3010 + web :4000 (env in packages/api/.env.local)
bun run test                   # bun test in api, web + landing
bun run typecheck              # tsc --noEmit in api + web
bun run check                  # Biome lint + format; `bunx biome check --write .` fixes
bun run --filter @tillia/web build
cd sites/docs && npx mint dev     # preview; `npx mint validate` + `npx mint broken-links` check
cd packages/garmin && ruff check . && python -m py_compile main.py
cd packages/api && bun run db:gen --name <name>   # migration from schema.ts
cd packages/api && bun run openapi   # the docs' API reference, after any /api route change
```

Run `check`, `typecheck` and `test` before saying a change is done.

## Conventions

- **Every query is scoped to the caller.** Routes read the member from the
  auth middleware; MCP tools get the caller from `handleMcp` and either
  filter by `user.id` or call `/api` in-process as the caller. Anything new
  that reads member data gets a test proving a second member can't see it.
- **Secrets never leave the server.** Stored credentials go through
  `src/utils/crypto.ts`; no response returns them, encrypted or not. Tokens
  and keys are stored as SHA-256.
- **Dependencies** are pinned once in the root `package.json` `catalog`;
  packages use `"catalog:"`. Don't add a dependency for something a few lines
  do.
- **Conventional commits**, enforced on PR titles (squash merge):
  `feat|fix|perf|refactor|docs|test|build|ci|chore|revert(scope)!: Subject`.
- **Tests encode why.** A test that can't fail when the rule it guards
  changes is wrong. Server tests boot the real app on a temporary database;
  prefer that over mocks.
- **Strict types, enforced.** `tsconfig.base.json` is `strict` plus
  `noUncheckedIndexedAccess` and friends; the API adds
  `exactOptionalPropertyTypes` (a patch key set to `undefined` means "leave
  it", so say `?: T | undefined` where that's meant). Biome errors on `any`,
  `!` non-null assertions, `@ts-ignore`, evolving `let`/`[]` types, floating
  promises (`void` one that's deliberately not awaited) and non-exhaustive
  switches, and `check`/CI fail on warnings, unused suppressions included. Fix
  the type; a `biome-ignore` needs a reason a reviewer would accept.
- **API types flow from the server** (`hc<AppType>`); never restate them in
  the web app.
- **Every form is a TanStack Form**, built with `useAppForm` from
  `packages/web/src/components/form.tsx`, never `useState` per input or
  `FormData` on submit. Type the values through `defaultValues` (nested
  objects and arrays included) and validate in `validators`: synchronous
  checks on change or blur, and server checks as debounced async validators
  (`onChangeAsyncDebounceMs`). Render with the kit's field components
  (`TextField`, `NumberField`, `DateField`, `ChoiceField`, `SubmitButton`), or
  add one there. Each component subscribes only to its own field
  (`useSelector`), gets a label and has its error wired to `aria-describedby`.
  Forms written before this rule (`sign-in.tsx`, `invite.$token.tsx`,
  `members.tsx`, `cycle-log-drawer.tsx`, `records_.$documentId.tsx`) move
  over when they're next changed.
- **No text in the code.** What a person reads is a message in
  `packages/web/src/i18n/en/` and every other language beside it, through
  `t("area.key")`; what the server says to them is in `packages/api/src/i18n/`,
  through `translatorOf(c)`. English is British and the source. Write whole
  sentences with ICU plurals, never pieces to join. Show dates and numbers
  through `@/i18n/format`, not `toFixed` or `toLocaleString`, and never read a
  number back out of formatted text. A table in `lib/` uses getters for its
  labels: it is built before the language is known. MCP tools, the API
  reference and logs stay in English.
- **Docs move with behaviour.** A new env var goes in `src/config.ts`,
  `.env.example` and `sites/docs/configuration.mdx`; a new MCP tool in
  `sites/docs/features/mcp.mdx`. A new or changed `/api` route gets a
  `describeRoute`, a `validator` for its input and a guard from
  `src/auth` (`requireAuth`), then `bun run openapi`.
- Nothing is medical advice: no diagnoses in UI copy or tool descriptions.

## Deploying: GitHub, docs and code stay in sync

GitHub (`tillia-dev/tillia`, branch `main`) is the source of truth. What's
live never runs ahead of it, and the docs never describe something the code
doesn't do.

- **Commit and push every change right away.** Order: commit, push, then
  deploy. Never deploy from a dirty tree or from commits that aren't on
  `origin/main` (`git status` clean and `git fetch && git status` up to date).
- **One change, every place that states it, in the same commit.** When
  behaviour, an env var, a command, a port or a default changes, update all
  of: the code, `sites/docs` (Mintlify), `sites/landing/public/setup.md`
  (what agents follow to install Tillia), `sites/landing/public/llms.txt`,
  the landing page copy if it states the fact, `.env.example` and `README.md`.
  Grep for the old value before committing.
- **Docs** (tillia.dev/docs): Mintlify deploys `sites/docs` from `main` on
  every push. Pushing is deploying; there is no other step. The landing
  Worker (`sites/landing/worker/index.ts`) proxies `/docs*` to Mintlify and
  redirects `docs.tillia.dev`; Mintlify's "Host at /docs" setting must stay on.
- **Landing** (tillia.dev): Cloudflare Worker `tillia-landing` on the "Tillia"
  account. After pushing: `cd sites/landing && bun run build && npx wrangler
  deploy`, then check the live page. Its links come from `sites/landing/.env`
  (gitignored: `VITE_DOCS_URL`, `VITE_GITHUB_URL`).
- **Update check counts**: every server asks `tillia.dev/api/version` once a
  day, and the landing Worker keeps totals in the D1 database `tillia-stats`
  (`sites/landing/migrations`; `npx wrangler d1 migrations apply STATS
  --remote` after adding one). Read them with `npx wrangler d1 execute STATS
  --remote --command "SELECT * FROM update_checks ORDER BY day DESC LIMIT 50"`.
- **Usage reports**: servers whose owner said yes report daily to
  `tillia.dev/api/usage`, kept in the same database (`hosts`, `host_usage`,
  `host_updates`, `host_integrations`). What is sent and kept is promised in
  `sites/docs/operations.mdx`, and is what those owners agreed to: adding
  anything to either needs asking them again, not just new docs. Never add
  anything about health, cycle tracking included.
- **The app** ships as the image `ghcr.io/tillia-dev/tillia`, built by the
  release workflow (release-please) from `main`. Nothing is deployed by hand.

## Gotchas

- **The docs have no package.json**: Mintlify's CLI (Node) previews and
  checks them; api and web run on Bun only.
- **Dev env goes in `packages/api/.env.local`, not `.env`**: `bun test` loads
  `.env` and the tests, which set their own environment, then fail.
- **Migrations run at boot**, when `src/db/index.ts` opens the database. Never
  edit the baseline or a released migration; generate a new one. Check with
  `bun scripts/schema-diff.ts <db> drizzle`.
- **`ENCRYPTION_KEY`** must be exactly 64 hex characters and look random;
  `src/config.ts` refuses anything else and the server won't start. Every
  variable is validated before the database is touched.
- **Sign-in modes are exclusive**: `TILLIA_ADMIN_*` (local) or
  `TILLIA_OIDC_*` (OIDC); both or neither stops the start.
- **Garmin runs as a child process**: the server spawns `python3
  packages/garmin/main.py` on 127.0.0.1 (`src/lib/garmin/service.ts`). Without
  its Python dependencies Garmin is reported unavailable, not an error; set
  `TILLIA_GARMIN=off` to skip it. The service handles one request at a time,
  so syncs never run concurrently.
- `packages/web/src/routeTree.gen.ts` is generated; don't edit it.
- `src/components/ui/` is vendored shadcn with Biome formatting off; keep
  edits there minimal.
