# Set up Tillia

> Instructions for an AI agent installing Tillia, a self-hosted health data app, on a server for a human. Follow the steps in order. Each one ends with a check: don't move on until it passes. Full documentation: https://tillia.dev/docs (every page is also available as Markdown at `<page>.md`, index at https://tillia.dev/docs/llms.txt).

Tillia is one Docker container (web app, API, sync scheduler, MCP server and an unofficial Garmin service) with one SQLite database on a volume. It is configured entirely by environment variables in a `.env` file. License: AGPL-3.0. Source: https://github.com/tillia-dev/tillia

## Rules for the agent

- **Ask, don't guess**, for anything only the human knows: the address people will use, the owner's email, the sign-in mode. Ask them all at once in step 1.
- **Never print secrets** (`ENCRYPTION_KEY`, the owner password, OIDC client secret) in your replies or in logs. Write them straight into `.env`.
- **Tell the human to keep a copy of `ENCRYPTION_KEY`** somewhere safe. If it's lost, every member has to reconnect Withings and Garmin and save their ntfy topic again; nothing else is lost.
- **Don't expose Tillia to the internet over plain http.** On a public address, put it behind a reverse proxy with TLS (step 6).
- **Ask once for changes outside Tillia's directory.** If the reverse proxy, identity provider, DNS or any other service is shared with other apps, list every change you'll make to them up front and ask the human once before making them, instead of stopping at each one.
- If a step fails, read `docker compose logs tillia`: a configuration mistake stops the start with a message that names the variable. Fix that variable; don't work around it.

## 1. Ask the human

Ask these together:

1. **Where will people reach Tillia?** Either this machine only (`http://localhost:3000`), or a public address such as `https://health.example.com` (they need a domain pointing at this server, and a reverse proxy; see step 6).
2. **How should people sign in?**
   - **Local accounts** (simplest): Tillia's own email and password. Ask for the owner's email. Generate the password for them (step 3) unless they want to choose one (at least 10 characters).
   - **OpenID Connect**: an existing provider such as Authelia, Authentik or Keycloak. Ask for the issuer URL, and tell them to register Tillia as a confidential client with the redirect URI `<ORIGIN>/auth/callback` and, if the provider asks for one ("initiate login URI", "launch URL"), the login start URL `<ORIGIN>/auth/login`, then give you the client ID and secret.
3. **Optional, can be done later:** Withings developer app credentials, whether to turn off the unofficial Garmin integration, an ntfy server for alerts when a sync keeps failing, and an OpenAI-compatible endpoint for reading uploaded lab reports.

## 2. Check the machine

```sh
docker --version
docker compose version
openssl version
curl --version
```

Check: all four print a version. Docker needs the Compose plugin (`docker compose`, not `docker-compose`). Tillia's image is built for linux/amd64 and linux/arm64.

## 3. Get Tillia and write `.env`

In the directory Tillia should live in (it holds `.env` and the compose file; the data goes in a Docker volume):

```sh
mkdir tillia && cd tillia
curl -fsSLO https://raw.githubusercontent.com/tillia-dev/tillia/main/docker-compose.yml
curl -fsSL https://raw.githubusercontent.com/tillia-dev/tillia/main/.env.example -o .env
```

The compose file runs the published image `ghcr.io/tillia-dev/tillia:latest` (also tagged `X.Y.Z` and `X.Y`, to pin a version).

Set these in `.env` (edit the existing lines; leave everything else commented out):

```sh
ORIGIN=<the address from step 1, no trailing slash, no path>
ENCRYPTION_KEY=<output of: openssl rand -hex 32>
```

Then exactly one sign-in mode.

Local accounts:

```sh
TILLIA_ADMIN_EMAIL=<owner email>
TILLIA_ADMIN_PASSWORD=<at least 10 characters, e.g. output of: openssl rand -base64 18>
```

OpenID Connect (comment out both `TILLIA_ADMIN_*` lines; setting both modes stops the start):

```sh
TILLIA_OIDC_ISSUER=<issuer URL>
TILLIA_OIDC_CLIENT_ID=<client id>
TILLIA_OIDC_CLIENT_SECRET=<client secret>
```

Check:

```sh
grep -E '^(ORIGIN|ENCRYPTION_KEY|TILLIA_)' .env | sed -E 's/(KEY|PASSWORD|SECRET)=.*/\1=<set>/'
```

shows `ORIGIN`, `ENCRYPTION_KEY=<set>` and one sign-in mode, and `ENCRYPTION_KEY` is 64 hex characters (`grep -E '^ENCRYPTION_KEY=[0-9a-f]{64}$' .env` matches).

## 4. Start it

```sh
docker compose up -d
```

The first start pulls the image. The database is created and migrated at the first start.

Check:

```sh
docker compose ps
curl -fsS http://localhost:3000/health
docker compose logs tillia | tail -20
```

The container is running, `/health` answers, and the log shows the start finished (for local accounts: `Owner account <email> created`). If the container restarts in a loop, the log's last error names the variable to fix.

## 5. Hand over to the human

Tell them:

- the address (`ORIGIN`), and how to sign in: the owner's email and password for local accounts (give the password once, privately), or "Continue with" their provider for OIDC;
- to keep `ENCRYPTION_KEY` somewhere safe (it's in `.env`);
- that once a day Tillia sends tillia.dev its version number, to say when there's an update, and that `TILLIA_UPDATE_CHECK=off` in `.env` stops it;
- that after signing in, Tillia walks them through first-run setup: name, profile and which integrations to connect;
- that with local accounts, setup ends by asking the owner whether Tillia may send tillia.dev a daily usage report. Nothing is sent without a yes. The answer is theirs: don't give it for them. `TILLIA_DO_NOT_TRACK=1` in `.env` skips the question.

## 6. Public address: reverse proxy with TLS

Skip this for `http://localhost:3000`.

Proxy the whole host to port 3000; don't serve Tillia under a subpath. `ORIGIN` must be exactly the URL people type. Forward `X-Forwarded-For`, and don't buffer responses (MCP streams). With Caddy, which gets TLS certificates by itself:

```text
health.example.com {
	reverse_proxy localhost:3000
}
```

If the proxy runs in Docker on the same network, use `tillia:3000` instead of `localhost:3000`. For Traefik and nginx, see https://tillia.dev/docs/operations.md

Check: `curl -fsS https://<domain>/health` answers from another machine, and the sign-in page loads at `https://<domain>`.

Once a proxy is in front, stop publishing port 3000 on all interfaces: in `docker-compose.yml`, change `"3000:3000"` to `"127.0.0.1:3000:3000"` (or remove `ports` if the proxy shares the Docker network), then `docker compose up -d`.

## 7. Optional features

Each needs a line or two in `.env`, then `docker compose up -d`.

- **Withings**: `WITHINGS_CLIENT_ID` and `WITHINGS_CLIENT_SECRET` from https://developer.withings.com, with the callback `<ORIGIN>/api/withings/callback` registered there. https://tillia.dev/docs/integrations/withings.md
- **Garmin (unofficial)**: on by default, each member signs in with their own Garmin account. `TILLIA_GARMIN=off` disables it. https://tillia.dev/docs/integrations/garmin.md
- **Sync alerts**: `TILLIA_NTFY_URL`, the bare `http(s)` origin of an ntfy server (`https://ntfy.sh`, a public third party, or their own; one that needs a login to publish isn't supported). Each member then sets a topic in Settings. https://tillia.dev/docs/notifications.md
- **WHOOP / NOOP**: nothing to configure; members upload an export. https://tillia.dev/docs/integrations/whoop.md
- **Reading lab reports**: `AI_BASE_URL`, `AI_TOKEN` and optionally `AI_MODEL`, for any OpenAI-compatible endpoint that accepts images and PDFs. Uploaded documents are sent there. https://tillia.dev/docs/features/documents.md
- **MCP for AI assistants**: nothing to configure. Add `<ORIGIN>/mcp` as a remote MCP server in the client; it signs in with OAuth. The address must be reachable from where the client runs. https://tillia.dev/docs/features/mcp.md

## Operating it

- **Data**: everything is in the `tillia-data` volume (`/data`: the database, uploaded documents, Garmin sessions). Back up that volume and `.env`.
- **Update**: `docker compose pull && docker compose up -d`. Migrations run at start; back up the volume first.
- **Update check**: once a day the server asks tillia.dev for the latest version, sending only its own version number. Tillia shows the owner a message when there is a newer one (every member with OpenID Connect), and Settings → About & feedback lists it. `TILLIA_UPDATE_CHECK=off` stops it. https://tillia.dev/docs/operations.md
- **Usage report**: off unless the owner says yes in first-run setup or in Settings → About & feedback. Once a day it sends the version, CPU type, number of members as a range, four features in use (yes or no) and the connected integrations, under a random ID. No health data, names or addresses. Turning it off deletes what was sent. `TILLIA_DO_NOT_TRACK=1` rules it out and keeps the update check from being counted.
- **Logs**: `docker compose logs -f tillia`.
- More: https://tillia.dev/docs/operations.md and https://tillia.dev/docs/configuration.md (every variable).
