# The Timeo server: one image, three processes (api, worker, scheduler).
# Build from the repo root:  docker build -f deploy/Dockerfile -t timeo-server .
FROM oven/bun:1 AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production --ignore-scripts

FROM oven/bun:1
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package.json tsconfig.json ./
COPY server ./server
COPY src ./src
USER bun
EXPOSE 8787
# server-only is stubbed by the preload; see server/preload.ts.
CMD ["bun", "--preload", "./server/preload.ts", "server/api.ts"]
