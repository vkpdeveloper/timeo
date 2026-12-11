# The Timeo queue. Build from the repo root (docker compose does this):
#   docker build -f apps/queue/Dockerfile -t timeo-queue .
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
RUN bun install --frozen-lockfile --production --ignore-scripts --filter @timeo/queue

COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps/queue ./apps/queue
WORKDIR /repo/apps/queue
USER bun
# One image, two commands: the worker (default) and the scheduler (see docker-compose.yml).
CMD ["bun", "--preload", "@timeo/jobs/preload", "src/worker.ts"]
