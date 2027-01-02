# Tillia

Self-hosted health and training data, with an MCP server for your AI assistant.

[![CI](https://github.com/tillia-dev/tillia/actions/workflows/ci.yml/badge.svg)](https://github.com/tillia-dev/tillia/actions/workflows/ci.yml)

Tillia pulls data from the services you already use into one SQLite database
you run yourself, and shows it in a web app (an installable PWA). It is one
container: a Bun server for the API, the web app and MCP, a built-in sync
scheduler, and the Python service it uses for Garmin.

## Features

- **Withings**: weight and body composition, through Withings' official API.
- **Garmin** (unofficial): sleep, resting heart rate, HRV, activities of
  every sport with routes. Uses the community `garminconnect` library; not affiliated with or
  endorsed by Garmin, and it can break when Garmin changes things.
- **WHOOP**: recovery, strain, HRV, skin temperature and sleep, imported
  from WHOOP's data export (or NOOP's, in the same format).
- **Fitness, fatigue and form**: a chart of training load over time, from every
  sport ([how it's calculated](https://tillia.dev/docs/features/fitness)).
- **Cycle tracking**: period, waking temperature, cervical mucus and LH tests,
  with ovulation detection from the temperature shift and predictions.
- **Lab results and documents**: upload lab reports and other records.
  Optionally, an OpenAI-compatible model of your choice (hosted or local) reads
  them and extracts results for review.
- **MCP server**: OAuth-protected, for Claude and other MCP clients.
- **Sync alerts** (optional): a message through [ntfy](https://ntfy.sh) when a
  sync keeps failing.
- **English, French and Spanish**: each member uses Tillia in their own language.
- **Multi-user**: every query is scoped to the signed-in member. Sign-in is
  local accounts with invites, or any OpenID Connect provider.
- **Self-hosted**: amd64 and arm64 images, configured entirely by environment
  variables.

Once a day, a server asks tillia.dev for the latest version, sending its own
version number and nothing else. Those requests are counted, per version;
`TILLIA_UPDATE_CHECK=off` stops them
([what is sent and kept](https://tillia.dev/docs/operations#update-check)).
A daily [usage report](https://tillia.dev/docs/operations#usage-report), with a
random ID and no health data, is sent only if the owner says yes, in first-run
setup or in Settings. `TILLIA_DO_NOT_TRACK=1` rules the report out and keeps the
update request, which is still made, from being counted.

Nothing Tillia shows is medical advice.

## Quickstart

You need Docker with the Compose plugin.

```sh
mkdir tillia && cd tillia
curl -fsSLO https://raw.githubusercontent.com/tillia-dev/tillia/main/docker-compose.yml
curl -fsSL https://raw.githubusercontent.com/tillia-dev/tillia/main/.env.example -o .env
openssl rand -hex 32   # put this in .env as ENCRYPTION_KEY, and keep a copy
```

In `.env`, set the owner account for local sign-in (the password needs at least
10 characters):

```sh
ORIGIN=http://localhost:3000
ENCRYPTION_KEY=<the 64 hex characters from above>
TILLIA_ADMIN_EMAIL=you@example.com
TILLIA_ADMIN_PASSWORD=a-long-password
```

```sh
docker compose up -d
```

Open http://localhost:3000 and sign in. To use an OpenID Connect provider
instead of local accounts, put Tillia behind a reverse proxy with TLS, or
connect Withings, Garmin, document reading and MCP clients, see the
[documentation](https://tillia.dev/docs).

## Screenshots

TODO: add screenshots once the UI is final.

## Documentation

https://tillia.dev/docs (source in [`sites/docs`](sites/docs)):
quickstart, configuration, authentication, integrations, MCP, operations and
security.

## Repository layout

`packages/` is the product: what ships in the Docker image. `sites/` is the
project's public sites (the docs, later the landing page), hosted on their
own and never part of the image or a release.

| Path | |
| --- | --- |
| [`packages/api`](packages/api) | Bun + Hono server: the API, sign-in, MCP, the sync scheduler; serves the built web app |
| [`packages/web`](packages/web) | The web app: React, TanStack Router and Query, Vite, PWA |
| [`packages/garmin`](packages/garmin) | Python service for Garmin Connect, run by the server as a child process |
| [`sites/docs`](sites/docs) | The documentation (Mintlify), built and hosted by Mintlify |

## Development

Needs [Bun](https://bun.sh) (version in `package.json`'s `packageManager`),
Python 3 for Garmin, and Node to preview the docs (`npx mint dev`).

```sh
bun install
mkdir -p packages/api/data                # gitignored
cp .env.example packages/api/.env.local   # then set ORIGIN=http://localhost:4000,
                                          # ENCRYPTION_KEY, TILLIA_ADMIN_*,
                                          # DB_FILE_NAME=data/tillia.db
bun run dev        # API on :3010, web app on http://localhost:4000
bun run test       # api, web + landing tests
bun run typecheck
bun run check      # Biome (lint + format)
```

Without Python and `packages/garmin/requirements.txt` installed, Garmin is
simply unavailable; set `TILLIA_GARMIN=off` to skip it. See
[CONTRIBUTING.md](CONTRIBUTING.md) for migrations, tests and conventions.

## Contributing, security, license

- [CONTRIBUTING.md](CONTRIBUTING.md)
- [SECURITY.md](SECURITY.md): report vulnerabilities privately, not in issues.
- [GNU Affero General Public License v3.0 only](LICENSE) (`AGPL-3.0-only`).
