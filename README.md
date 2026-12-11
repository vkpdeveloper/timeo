# Timeo

A calm, mobile-first planner for the things that matter: 12-week seasons, goals, time blocks, focus
sessions and honest weekly reviews (the GPS method: **Goal, Plan, System**), with a full gym and
nutrition tracker built in. Installable as an app on iPhone and Android.

## What's inside

| Area | What it does |
| --- | --- |
| **Today** | Coach read for the day, now/next block, tasks, today's training and nutrition, and the *Ask Timi* bar. |
| **Goals** | 12-week seasons. Brain dump → goals → Core / Secondary / Support tiers with weekly hours → milestones → weekly steps. Each goal gets an honest On track / Adjust / Off track status with reasons and one-tap fixes. Plan strength score. |
| **Plan** | Day and week calendar with time blocks tied to goals. Tracks reschedules (drift). Gym days appear automatically. |
| **Focus** | Full-screen focus timer against a block, task or goal. Rates focus and energy after; computes a focus quality score. |
| **Fitness** | Weekly split, routines with rep ranges, a one-handed set logger with rest timer and last-session numbers, history, PRs, estimated 1RM, body weight, diet plans (plus a plan library), meals and water. **Program presets**: load a whole split in one tap, or save your own. JSON import for existing training logs. |
| **Review** | Evening reflection, weekly review per goal (builds each goal's trajectory), focus chart and energy report. |
| **Timi (AI)** | Timi, a GPS-aware assistant on Claude Haiku 5.5. It creates seasons, goals, milestones and weekly steps, plans your week into time blocks, protects time, edits your gym split, and logs workouts, meals, water, weight and reflections, each reply undoable. Answers questions about your data in a line. Type or speak. |

The coach (statuses, drift reasons, plan strength, protect-time suggestions) is deterministic. AI is
only used by the assistant (`/assistant` in the web app, `packages/core/src/ai`).

## Stack

- Next.js 16 (App Router, Cache Components, Server Actions), React 19, Tailwind CSS 4
- Drizzle ORM on Turso (libSQL)
- Claude Haiku 5.5 (medium effort) through the official Anthropic SDK (`@anthropic-ai/sdk`); shadcn AI Elements for the chat UI
- The Timeo server (`apps/server`, `apps/queue`): Bun, Hono and BullMQ on Redis, for background runs, schedules and users' own Claude keys
- Bun workspaces as the package manager (one `bun.lock` at the root)
- PWA: web manifest, icons, service worker with offline fallback

## Run locally

```bash
bun install                                  # installs every app and package
cp apps/web/.env.example apps/web/.env.local # fill in the values
bun run db:migrate                           # applies packages/db/drizzle to your Turso database
bun run dev                                  # the web app on :3000
```

Every command runs from the repo root. `bun run typecheck` checks all apps and packages.

Open http://localhost:3000, create an account, and the Pull A / Push A / Pull B / Push B / Legs
program is loaded for you. Switch programs any time in Fitness → Programs.

### Environment

| Variable | Purpose |
| --- | --- |
| `TURSO_DATABASE_URL` | `libsql://…` database URL |
| `TURSO_AUTH_TOKEN` | Turso auth token |
| `TIMEO_API_URL` | The Timeo server, e.g. `https://api.timeo.ordinity.com`. Timi runs only there, on each user's own Claude key. While unset, Timi shows "not connected" and the rest of the app works. |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase web app config (Project settings → General → Your apps) |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | Firebase Web Push certificate key (Project settings → Cloud Messaging) |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Firebase service account for sending (Project settings → Service accounts). Also on the Timeo server. |
| `CRON_SECRET` | Protects `/api/cron/notify` (sent as `Authorization: Bearer …`) |

### Reminders (push notifications)

Notifications go through Firebase Cloud Messaging. Each device registers with FCM when the user
turns notifications on (Settings → Notifications) and is stored by its Firebase Installation ID
(`push_devices`). The app's own service worker (`apps/web/public/sw.js`) shows them. Until the
Firebase variables are set, notifications are simply off. On iPhone, add Timeo to the Home Screen
first (iOS 16.4+).

Time-based reminders (block starting, gym session, morning read, evening check-in, Sunday review,
water) are sent by `/api/cron/notify`, which needs to be called every ~5 minutes:

- **Default: Cloudflare Workers (free).** `cron/` holds a tiny Worker with a `*/5 * * * *` Cron
  Trigger that calls the endpoint with `CRON_SECRET`. From `cron/`:
  `npx wrangler login`, `npx wrangler deploy`, then `npx wrangler secret put CRON_SECRET` (same value
  as on Vercel). Change `TIMEO_URL` in `cron/wrangler.toml` if your site isn't
  `https://timeo-five.vercel.app`. Logs: `npx wrangler tail timeo-cron`.
- **Manual run:** the GitHub Actions workflow (`.github/workflows/reminders.yml`, *Run workflow*)
  authenticates with a GitHub OIDC token instead of a secret (repository must match
  `CRON_GITHUB_REPO`, default `vkpdeveloper/timeo`).
- **Vercel Pro:** alternatively add `"crons": [{ "path": "/api/cron/notify", "schedule": "*/5 * * * *" }]`
  to `vercel.json` (Vercel sends the `CRON_SECRET` automatically). Hobby only allows daily crons.

Assistant messages run in the background and push "Done" when the app isn't open.

With the Timeo server running, its scheduler sends the same reminders every 5 minutes, so the
Cloudflare cron can be turned off once the server is up. Running both for a while is safe: each
reminder is logged in `notification_log` and sent once.

## Repo layout

A Bun workspace: three apps and the code they share.

| Path | What it is |
| --- | --- |
| `apps/web` | The Next.js app (on Vercel). |
| `apps/server` | The Timeo API: Hono on Bun. Starts and reads Timi runs; saves, checks and removes a user's Claude key. Auth is the user's session token (bearer from the web app, or the session cookie). |
| `apps/queue` | BullMQ on Redis. `src/worker.ts` runs Timi (the Claude tool loop), reminders, and marks dead runs; `src/scheduler.ts` writes the recurring schedules into Redis and exits. |
| `packages/core` | Shared logic with no Next or React: AI (Claude, tools, runs, keys), sessions, queries, dates, coach, fitness, push sending. |
| `packages/db` | Drizzle schema, client and migrations (`packages/db/drizzle`). |
| `packages/jobs` | Queue names, the server's env check, and the preload that lets Bun run `server-only` code. |

## The Timeo server

`apps/server` and `apps/queue` share `packages/*` with the web app and talk to the same Turso database.
Run them locally (needs Redis):

```bash
REDIS_URL=redis://localhost:6379 bun run server:dev
REDIS_URL=redis://localhost:6379 bun run worker:dev
```

Deploy on your own machine with Docker Compose, from the repo root. It runs the API, the worker,
the scheduler and Redis. There is no proxy image: Bun serves HTTP itself, and HTTPS too if you mount
a certificate and set `TLS_CERT_FILE` and `TLS_KEY_FILE` (see `docker-compose.yml`).

```bash
cp server.env.example server.env   # fill in the values
docker compose up -d --build
```

To run the web app here too, fill in `APP_URL` and `RESEND_API_KEY` in `server.env`, then run the
command below. It listens on `127.0.0.1:3000` (`WEB_PORT` changes it) for a reverse proxy on this
machine, e.g. `portless alias timeo 3000`.

```bash
docker compose --env-file server.env --profile web up -d --build
```

`--env-file` passes the `NEXT_PUBLIC_FIREBASE_*` values from `server.env` to the web build (the browser
needs them baked in); without it the app builds with notifications off.

The API listens on port 8787 (`API_PORT` changes the host port). Point an A record for
`api.timeo.ordinity.com` at the machine (or put it behind your existing load balancer), then set
`TIMEO_API_URL` on Vercel.

### Users' own Claude keys

Settings → Assistant lets each user add their own Claude API key. The key goes to the server once,
is checked with Claude, then stored encrypted with AES-256-GCM (`packages/core/src/ai/keys.ts`) under
`AI_KEY_ENCRYPTION_KEY`, with the user id bound in. Only the server can decrypt it, only to call
Claude, and no response ever includes it: apps see the last 4 characters. There is no app-wide key:
a user without one sees "Timi needs your Claude key" with a link to Settings → Assistant, and every
agent skips them. Each account gets 3 runs at once, 120 an hour and 1,000 a day.

### Speed and offline

- Functions run in Mumbai (`vercel.json` → `regions: ["bom1"]`), next to the Turso database.
- The service worker keeps a snapshot of every page you visit in IndexedDB. Opening the app shows
  the last copy instantly (no cold start), fetches a fresh one in the background, then refreshes the
  data in place. A small "Updated X ago · Refresh" pill shows while you're looking at a saved copy.
- Visited screens stay in the in-memory router cache for 5 minutes (`staleTimes`), so tab switches
  are instant; any change you make refreshes them. Pull down at the top of a page to refresh.

### Database

Schema lives in `packages/db/src/schema.ts`. After changing it:

```bash
bun run db:generate   # writes a new SQL migration to packages/db/drizzle
bun run db:migrate    # applies it
```

## Deploy (Vercel)

1. Import the GitHub repo in Vercel (framework preset: Next.js) and set **Root Directory** to
   `apps/web`, with "Include files outside the root directory" on (the app imports `packages/*`).
2. Add `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, and `TIMEO_API_URL` as environment variables.
   No Claude key goes on Vercel: users add their own, and only the server opens them.
3. Deploy. Run `bun run db:migrate` from the repo root after schema changes.

Without `TIMEO_API_URL`, Timi shows "Timi isn't connected yet" and every other screen works.

## Install

Timeo is a full PWA (manifest with screenshots and shortcuts, offline fallback, push).

- **iPhone / iPad:** Safari → Share → *Add to Home Screen*.
- **Android:** Chrome shows *Install app*; Settings → App → Install also works.
- **Desktop (Chrome, Edge):** the install icon in the address bar, or Settings → Install.

## Web app layout

```
apps/web/src/
  app/(auth)/        login, signup
  app/(app)/         Today, Plan, Goals, Fitness, Review, Settings (tab bar shell)
  app/(focus)/       full-screen focus timer
  app/(assistant)/   full-screen AI assistant
  actions/           shared server actions (tasks, blocks, health, AI)
  components/ui/     design system primitives
  components/ai-elements/, components/shadcn/   shadcn AI Elements (themed to Timeo tokens)
  components/forms/  shared bottom sheets (task, block, meal, weigh-in)
  lib/               auth, UI helpers, the client side of Timi runs
```

See `AGENTS.md` for code conventions.
