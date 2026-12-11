# The Timeo server. Build from the repo root (docker compose does this):
#   docker build -f apps/server/Dockerfile -t timeo-server .
FROM oven/bun:1
WORKDIR /repo
ENV NODE_ENV=production
# Every workspace manifest, so the lockfile matches; only this app's packages are installed.
COPY package.json bun.lock ./
COPY apps/web/package.json apps/web/
COPY apps/server/package.json apps/server/
COPY apps/queue/package.json apps/queue/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/jobs/package.json packages/jobs/
RUN bun install --frozen-lockfile --production --ignore-scripts --filter @timeo/server

COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps/server ./apps/server
WORKDIR /repo/apps/server
USER bun
EXPOSE 8787
# server-only is stubbed by the preload; see packages/jobs/src/preload.ts.
CMD ["bun", "--preload", "@timeo/jobs/preload", "src/index.ts"]
