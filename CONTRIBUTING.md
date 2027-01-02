# Contributing

Thanks for helping. Bug reports and pull requests are welcome; for anything
large (a new integration, a schema change, a new dependency), open an issue
first so we can agree on the shape before you spend time on it.

Security issues: don't open an issue, see [SECURITY.md](SECURITY.md).

## Setup

Needs [Bun](https://bun.sh) (the version in `package.json`'s
`packageManager`), Python 3 with `pip` for the Garmin service (optional), and
Node for previewing the docs (`npx mint dev` in `sites/docs`).

```sh
bun install
mkdir -p packages/api/data
cp .env.example packages/api/.env.local
```

In `packages/api/.env.local` set `ORIGIN=http://localhost:4000`,
`ENCRYPTION_KEY` (`openssl rand -hex 32`), `TILLIA_ADMIN_EMAIL`,
`TILLIA_ADMIN_PASSWORD` and `DB_FILE_NAME=data/tillia.db`. Use `.env.local`,
not `.env`: `bun test` loads `.env` and the tests set their own environment.
For Garmin, `pip install -r packages/garmin/requirements.txt` (a virtualenv is
fine; the server runs `python3` from `PATH`), or set `TILLIA_GARMIN=off`.

```sh
bun run dev    # API on :3010, web app on http://localhost:4000 (use this one)
```

## Layout

`packages/` is the product: what ships in the Docker image. `sites/` is the
project's public sites (the docs, later the landing page), hosted on their
own and never part of the image or a release.

| Path | |
| --- | --- |
| `packages/api` | Bun + Hono server: API, sign-in, MCP, scheduler. See its README |
| `packages/web` | React PWA, built with Vite, served by the API in production |
| `packages/garmin` | Python Garmin Connect service, run by the API as a child process |
| `sites/docs` | Documentation (Mintlify: `docs.json` + MDX, no build) |
| `.github/` | CI, release, CodeQL, PR title check, Renovate |

Dependency versions live once, in the root `package.json`'s `catalog`; packages
refer to them as `"catalog:"`.

## Checks

All of these run in CI and must pass:

```sh
bun run check       # Biome: lint + format (bunx biome check --write . to fix)
bun run typecheck   # tsc, api + web
bun run test        # bun test, api, web + landing
cd packages/garmin && ruff check . && python -m py_compile main.py
cd sites/docs && npx mint validate && npx mint broken-links
```

Tests encode *why* a behaviour matters, not just what it does: a test that
can't fail when the rule it guards changes isn't worth having. Server tests
boot the real app against a temporary database (`packages/api/test`); anything
that reads member data needs a case proving another member can't see it.

## Pull requests

- PRs are squash-merged, so the **PR title** becomes the commit on `main` and
  must be a [conventional commit](https://www.conventionalcommits.org):
  `type(scope): Subject`, with type one of `feat`, `fix`, `perf`, `refactor`,
  `docs`, `test`, `build`, `ci`, `chore`, `revert`. The scope is optional;
  `!` marks a breaking change. release-please builds the changelog and the
  version from these.
- One change per PR. Update the docs (`sites/docs`) when behaviour or
  configuration changes, and `.env.example` when a variable is added.
- Don't commit `.env` files, databases or real health data, including in test
  fixtures.

## Database migrations

The schema is `packages/api/src/db/schema.ts` (Drizzle, SQLite).

1. Change the schema.
2. `cd packages/api && bun run db:gen --name <what_changed>` writes
   `drizzle/<timestamp>_<what_changed>/`. Read the generated SQL.
3. Commit the schema change and the migration together. Migrations run
   automatically when the server opens the database.

Never edit the baseline migration or any migration that has been released:
existing installs have recorded it as applied and won't run it again. To check
that a database and the migrations agree:

```sh
cd packages/api
bun scripts/schema-diff.ts /path/to/tillia.db drizzle   # prints "identical" or the differences
```

## Adding an MCP tool

Tools are registered in `packages/api/src/mcp/server.ts`, in `memberTools`,
with a zod input schema and a description written for the model (say what it
returns, the defaults, and that nothing is medical advice). The server is
built per request for the signed-in caller: scope every query to that caller,
or call `/api` in-process as the caller the way the existing tools do. Add a
test in `packages/api/test` that calls the tool through the MCP flow, and list
the tool in `sites/docs/features/mcp.mdx`.

## Adding an integration

Briefly, following Withings (official OAuth API) and Garmin:

- a client in `packages/api/src/lib/<vendor>/` (`sdk.ts`, `types.ts`,
  `constants.ts`);
- a route group in `packages/api/src/routes/<vendor>.ts`, mounted in
  `src/app.ts`, for connecting and status;
- a branch in `syncIntegration` (`src/lib/sync.ts`) so the scheduler and the
  Sync button pick it up;
- credentials encrypted with `src/utils/crypto.ts` and never returned by any
  response;
- new environment variables validated in `src/config.ts`, listed in
  `.env.example` and `sites/docs/configuration.mdx`;
- an unconfigured state in the web app that links to a new docs page through
  `docsUrl` (`packages/web/src/lib/docs.ts`).

## Code style

[Biome](https://biomejs.dev) formats and lints everything (tabs, double
quotes); `biome.json` is the source of truth. Python is checked with ruff.
TypeScript is strict; API types reach the web app through Hono's typed client
rather than being restated. Comments explain why, not what.

## License

By contributing you agree that your contributions are licensed under the
[GNU AGPL v3.0 only](LICENSE), the project's license.
