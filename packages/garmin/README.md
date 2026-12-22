# garmin

A small Python HTTP service that talks to Garmin Connect through the community
[`garminconnect`](https://github.com/cyberjunky/python-garminconnect) library.
**Unofficial**: not affiliated with or endorsed by Garmin, and it breaks when
Garmin changes its sign-in or endpoints until the library catches up.

`packages/api` normally runs it as a child process on 127.0.0.1 with a fresh
admin key at each start (`src/lib/garmin/service.ts`); the image includes it.
It can also run on its own, with the server's `GARMIN_API_URL` and
`GARMIN_ADMIN_KEY` pointing at it (see the docs' Garmin page,
`sites/docs/integrations/garmin.mdx`).

## Run

```sh
pip install -r requirements.txt
GARMIN_ADMIN_KEY=... python main.py
```

| Variable | Default | |
| --- | --- | --- |
| `GARMIN_ADMIN_KEY` | | Checked on every call except `/health`, as `Authorization: Bearer <key>` or `X-API-Key: <key>`. **Unset, every call is allowed**: always set it when running the service yourself |
| `GARMINTOKENS` | `/data/.garminconnect` | Garmin sessions, one directory per account under `accounts/` |
| `HOST` | every interface | |
| `PORT` | `3011` | |

A wrong or missing key answers `403`. A failed Garmin request answers `401`
when the member's sign-in is no longer accepted, `429` when Garmin is limiting
requests and `502` otherwise: the server tells the member which.

`POST /update-credentials` (`{account, email, password, fresh?}`) signs in
with the password only when the account's saved session is missing, for
another email, or refused by Garmin; a rate limit or network error keeps the
saved tokens. `"fresh": true` always checks the password, and a failed sign-in
keeps the old session. `DELETE /account` (with `X-Garmin-Account`) deletes that
account's tokens.

Next to each token directory, `accounts/<account>.email` holds a hash of the
account and email, to tell when the email changed.

There is no `.env` loading: set the variables in the environment. Keep it on
a private network: it holds live Garmin sessions, and the admin key is its
only protection.

## Develop

```sh
pip install -r requirements.txt -r requirements-dev.txt
python -m py_compile main.py
ruff check .
python -m unittest
```

`requirements.txt` pins the whole dependency tree (the image installs it with
`--no-deps`; CI runs `pip check`). The endpoints are listed in
[`docs/documentation.md`](docs/documentation.md).
