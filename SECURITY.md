# Security policy

Tillia stores health records, Garmin passwords and Withings tokens. Security
reports are welcome and taken seriously.

## Supported versions

Only the latest release gets security fixes. Upgrade before reporting if you
can; say which version you found the issue in either way.

## Reporting a vulnerability

Please don't open a public issue, discussion or pull request.

Report privately through GitHub: on https://github.com/tillia-dev/tillia, open the
**Security** tab and choose **Report a vulnerability**. Only the maintainers
see the report.

Include what you can of:

- the affected version (image tag or commit) and sign-in mode (local or OIDC);
- what an attacker can do, and what they need first (an account, network
  access, a malicious document, an MCP client, …);
- steps to reproduce, or a proof of concept;
- relevant configuration, with secrets removed;
- whether you want to be credited, and how.

## What to expect

Tillia is maintained by one person in their spare time, so these are aims,
not guarantees:

- an acknowledgement within a week;
- an assessment, and a plan if it's confirmed, within a few weeks;
- a fix in a release, with a GitHub security advisory crediting you unless
  you'd rather not be named.

Please give a reasonable time to ship a fix before disclosing publicly; the date
can be agreed together.

## Scope

In scope: the code in this repository and the published container image.

Out of scope, or limited:

- **Garmin** is an unofficial integration: it signs in to Garmin Connect with
  the member's own credentials through the community `garminconnect` library.
  Issues in Garmin's services or in that library belong upstream; how Tillia
  stores and uses the credentials is in scope.
- **Deployment**: self-hosters are responsible for TLS, the reverse proxy,
  network exposure, host security, backups and keeping `ENCRYPTION_KEY`
  secret. An `http` `ORIGIN` sends the session cookie in the clear by design
  (for LAN installs).
- **Document reading** sends uploaded documents to whatever `AI_BASE_URL`
  points at; that provider's handling of the data is outside Tillia.
- Findings that need an already-compromised server, database or `.env`.

## Security design, in short

- Stored credentials (Garmin email and password, Withings tokens) are
  encrypted with AES-256-GCM under a key derived from `ENCRYPTION_KEY`, which
  must be 64 random hex characters; the server refuses to start otherwise. No
  API response returns them.
- Local passwords are hashed with argon2id. Session cookies, OAuth tokens and
  personal keys are stored only as SHA-256 hashes; personal keys are shown
  once and compared in constant time.
- Local sign-in is rate limited. With an `https` origin the session cookie is
  `__Host-` prefixed and `Secure`; state-changing requests must come from
  `ORIGIN`.
- MCP clients sign in through Tillia's own OAuth authorization server (PKCE S256,
  dynamic client registration, rotating refresh tokens).
- Every query is scoped to the signed-in member.
- Uploaded documents are served sandboxed (`Content-Security-Policy: sandbox`,
  `nosniff`). The image runs as an unprivileged user.

Details: the [security page](https://docs.tillia.dev/security)
of the documentation (`sites/docs/security.mdx`).
