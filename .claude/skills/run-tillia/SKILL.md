---
name: run-tillia
description: Run Tillia locally with fake Garmin and Withings data and sign in through the T3 preview browser. Use to try a change in the real app, take a screenshot, reproduce a sync or import bug, or give the user a signed-in local instance on :4000.
---

# Run Tillia locally with fake data

One command starts the api (:3010) and web (:4000) against fake Garmin and
Withings accounts, seeds the owner's history on first run, and prints the
sign-in. No real accounts, no network to Garmin or Withings.

## Start

From the repo root, in the background (it keeps running):

```bash
bun run dev:fakes > packages/e2e/.dev.log 2>&1        # run_in_background
bun run dev:fakes -- --reset                         # throw the database away first
bun run dev:fakes -- --update                        # as if a newer release were out
```

Wait for the banner, which names the email; the password is only in
`packages/e2e/.dev/credentials.json` (kept across restarts, never logged):

```bash
grep -A3 "tillia dev with fakes" packages/e2e/.dev.log
cat packages/e2e/.dev/credentials.json
```

If :4000 or :3010 is taken, another dev server is running: stop it, or ask
the user, before starting a second.

## What you get

- **Owner**: `owner@example.com` with a generated password (local sign-in mode),
  already past onboarding (name, sex and birth date set), so `/settings` and
  the dashboard open straight away.
- **Garmin** (fake `garminconnect` in `packages/e2e/garmin-fake`, put in front
  of the real `packages/garmin/main.py` through a `python3` shim): daily
  sleep, heart rate, HRV, stress, body battery, SpO2, respiration and
  summaries from 2023-03-01 to today, about 5 activities a week
  (runs, strength, rides, swims, hikes and one type Tillia doesn't know). Any
  email and password connect. Every call main.py makes is logged to
  `packages/e2e/.dev/fake-garmin.log`.
- **Withings** (`packages/e2e/withings-fake.ts`): weighings on the 1st,
  10th and 20th of each month from 2024-01, served in pages of 2 so paging
  bugs show. The browser's Connect button goes to the real Withings and
  can't finish locally; the seed connects through the callback instead.
- **First run** connects both for the owner, and each queues its history
  import (walk back month by month until 12 empty months). Watch
  `jobs: import … done` in the log.
- Everything lives in `packages/e2e/.dev` (gitignored). The environment is
  passed to the dev server directly, so `packages/api/.env.local` doesn't
  change it, except that one setting `TILLIA_OIDC_*` clashes with local
  sign-in.

## Failing syncs and alerts

`packages/e2e/.dev/fake-garmin-control.json` makes the fake Garmin fail:
`{"fail": "auth"}`, `"rate_limit"`, `"network"` or one method name such as
`"get_all_day_stress"`; `{"password": "x"}` refuses any other password.
`packages/e2e/.dev/fail-withings` holds a Withings status (401: reconnect,
601: rate limited). Remove the file to recover. Notifications go to a fake
ntfy: set any topic, and read `packages/e2e/.dev/ntfy.log`.

## Sign in through T3, not the user's browser

Use the T3 preview tools (`preview_open`, `preview_snapshot`, `preview_act`).
Never drive the user's own browser (Vivaldi / chrome-devtools MCP) for this.

1. `preview_open` with `target: { kind: "environment-port", port: 4000, path: "/login" }`.
2. `preview_snapshot`, then `preview_act` `type` into the Email and Password
   textboxes by their `aria-ref`, then `press` `Enter`. Take a fresh snapshot
   after anything re-renders: refs die on navigation.
3. Confirm with the server log (`GET /api/me 200`) or a snapshot of `/settings`.

Quicker, and immune to re-renders: sign in from inside the tab with
`preview_evaluate` and
`fetch("/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password})}).then(r=>r.status)`
(204 is signed in), then `preview_navigate` to the page.

A restart of `dev:fakes` keeps the database but signs the tab out: sign in
again. A background task stops at its time limit (two hours at most), so
start it with the longest `timeout` allowed and restart it when told it
stopped.

## Fresh members and more data

- A second member: as the owner, invite one from Settings → Members, or reuse
  the pattern in `packages/api/test/local-auth.test.ts`.
- Re-run an import: `POST /api/integrations/:vendor/import` (or the
  "Import history" button in Settings → Integrations → Garmin or Withings).
- Change what the fakes return by editing `garmin-fake/garminconnect/__init__.py`
  or `withings-fake.ts`; then `--reset`.

## Tests with the same fakes

`cd packages/e2e && bun run test:e2e` boots the real app on a temp database
and checks a full Garmin and Withings history import end to end (about 12 s).
It's not part of the root `bun run test`.

## Stop

Stop the background task (TaskStop / kill its id); it stops the dev servers
and the Withings fake with it. Close any preview tab you opened unless the
user is using it.
