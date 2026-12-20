# syntax=docker/dockerfile:1
#
# tillia in one image: the Bun server (API, web app, MCP, the periodic sync)
# and the Python garmin service it runs as a child process on 127.0.0.1.
# Everything it writes is under /data: the SQLite file, uploaded documents
# (/data/documents) and Garmin sessions (/data/garmin).
#
#   docker build -t tillia .
#
# Builds for linux/amd64 and linux/arm64: no step compiles anything, and the
# Python packages are installed from wheels only.

# Keep in step with the Bun the repo is developed on (`bun --version`).
# Pinned by digest (the multi-arch index), so a re-pushed tag can't change
# what gets built. Debian 13: python3 is 3.13.
ARG BUN_IMAGE=oven/bun:1.4.4-slim@sha256:1846adf22496bd711036aae8be147e57bdebbaea2e5264e3e0b5af1db187d9a4

# Every workspace manifest and the lockfile, nothing else: `bun install
# --frozen-lockfile` needs all of them, and copying only these keeps the
# install layers cached across source-only changes.
FROM ${BUN_IMAGE} AS manifests
WORKDIR /src
COPY . .
RUN find . -name package.json -not -path "*/node_modules/*" -print0 \
	| xargs -0 -I{} install -D -m 644 {} /manifests/{} \
	&& cp bun.lock bunfig.toml /manifests/

# The web app is static files: built once on the build machine's own
# platform, whatever the target.
FROM --platform=$BUILDPLATFORM ${BUN_IMAGE} AS web
WORKDIR /app
COPY --from=manifests /manifests/ ./
# --ignore-scripts: the lockfile's install scripts are esbuild's optional
# check; its binary comes as a prebuilt optional package.
RUN bun install --frozen-lockfile --ignore-scripts --filter ./packages/web
COPY tsconfig.base.json ./
COPY packages ./packages
# The commit, for the account menu: Vite bakes VITE_* into the bundle.
ARG GIT_SHA=
ENV VITE_GIT_SHA=${GIT_SHA}
RUN bun run --cwd packages/web build

# The server's production dependencies (plain JavaScript; SQLite is Bun's own).
FROM ${BUN_IMAGE} AS api
WORKDIR /app
COPY --from=manifests /manifests/ ./
RUN bun install --frozen-lockfile --ignore-scripts --production --filter ./packages/api

# The garmin service's dependencies, in a virtualenv the final stage copies:
# pip and python3-venv stay here.
FROM ${BUN_IMAGE} AS garmin
RUN apt-get update \
	&& apt-get install -y --no-install-recommends python3 python3-venv \
	&& rm -rf /var/lib/apt/lists/*
COPY packages/garmin/requirements.txt /tmp/requirements.txt
RUN python3 -m venv /opt/garmin \
	&& /opt/garmin/bin/pip install --no-cache-dir --no-deps --only-binary=:all: -r /tmp/requirements.txt \
	&& /opt/garmin/bin/pip uninstall -y pip

FROM ${BUN_IMAGE}
# The interpreter the virtualenv points at (same base, same path).
RUN apt-get update \
	&& apt-get install -y --no-install-recommends python3 \
	&& rm -rf /var/lib/apt/lists/*
COPY --from=garmin /opt/garmin /opt/garmin
WORKDIR /app
COPY --from=api /app ./
COPY packages/api ./packages/api
COPY packages/garmin/main.py ./packages/garmin/main.py
COPY --from=web /app/packages/web/dist ./static
RUN mkdir /data && chown bun:bun /data
# python3 is the virtualenv's, which the server looks for to run the garmin
# service. Every path the server writes is under /data.
ENV PATH=/opt/garmin/bin:$PATH \
	NODE_ENV=production \
	PORT=3000 \
	STATIC_DIR=/app/static \
	DB_FILE_NAME=/data/tillia.db
VOLUME /data
WORKDIR /app/packages/api
USER bun
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
	CMD ["bun", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["bun", "src/index.ts"]
