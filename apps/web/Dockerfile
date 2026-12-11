# The Timeo web app (Next.js, standalone output). Build from the repo root (docker compose does this):
#   docker build -f apps/web/Dockerfile -t timeo-web .
FROM node:24-slim AS build
COPY --from=oven/bun:1 /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /repo
# Every workspace manifest, so the lockfile matches.
COPY package.json bun.lock ./
COPY apps/web/package.json apps/web/
COPY apps/server/package.json apps/server/
COPY apps/queue/package.json apps/queue/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/jobs/package.json packages/jobs/
RUN bun install --frozen-lockfile --ignore-scripts --filter @timeo/web

COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps/web ./apps/web
WORKDIR /repo/apps/web
# Firebase's browser config is public and Next inlines it into the client at build time.
# Empty values build an app with notifications off.
ARG NEXT_PUBLIC_FIREBASE_API_KEY NEXT_PUBLIC_FIREBASE_PROJECT_ID NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID \
    NEXT_PUBLIC_FIREBASE_APP_ID NEXT_PUBLIC_FIREBASE_VAPID_KEY
ENV NEXT_TELEMETRY_DISABLED=1
RUN bun run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
# The standalone output mirrors the repo layout (outputFileTracingRoot is the repo root).
COPY --from=build --chown=node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
