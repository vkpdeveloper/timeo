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
only used by the assistant (`/assistant`, `src/app/api/assistant`, `src/lib/ai`).

## Stack

- Next.js 16 (App Router, Cache Components, Server Actions), React 19, Tailwind CSS 4
- Drizzle ORM on Turso (libSQL)
- Claude Haiku 5.5 (medium effort) through the official Anthropic SDK (`@anthropic-ai/sdk`); shadcn AI Elements for the chat UI
- The Timeo server (`server/`): Bun, Hono and BullMQ on Redis, for background runs, schedules and users' own Claude keys
- Bun as the package manager (`bun.lock`)
- PWA: web manifest, icons, service worker with offline fallback

## Run locally

```bash
bun install
cp .env.example .env.local   # fill in the values
bun run db:migrate           # applies drizzle/ migrations to your Turso database
bun run dev
```

Open http://localhost:3000, create an account, and the Pull A / Push A / Pull B / Push B / Legs
program is loaded for you. Switch programs any time in Fitness → Programs.

### Environment

| Variable | Purpose |
| --- | --- |
| `TURSO_DATABASE_URL` | `libsql://…` database URL |
| `TURSO_AUTH_TOKEN` | Turso auth token |
| `ANTHROPIC_API_KEY` | Claude key for Timi when it runs on Vercel (no `TIMEO_API_URL`). Optional; the rest of the app works without it. |
| `TIMEO_API_URL` | The Timeo server, e.g. `https://api.timeo.ordinity.com`. When set, Timi runs on the server and users can add their own Claude key. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Web Push public key (`npx web-push generate-vapid-keys`) |
| `VAPID_PRIVATE_KEY` | Web Push private key |
| `VAPID_SUBJECT` | `mailto:` contact for the push service |
| `CRON_SECRET` | Protects `/api/cron/notify` (sent as `Authorization: Bearer …`) |

### Reminders (push notifications)

Notifications use the standard Web Push protocol with your own VAPID keys, delivered by the
service worker (`public/sw.js`). No Firebase SDK. Each device opts in under
Settings → Notifications. On iPhone, add Timeo to the Home Screen first (iOS 16.4+).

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

## The Timeo server

`server/` is a Bun service that shares `src/` with the Next app and talks to the same Turso database.
It runs as three processes from one image:

| Process | What it does |
| --- | --- |
| `api` (`server/api.ts`) | Hono HTTP API: start and read Timi runs, save, check and remove a user's Claude key. Auth is the user's session token (bearer from the Next app, or the session cookie). |
| `worker` (`server/worker.ts`) | BullMQ worker: runs Timi (the Claude tool loop in `src/lib/ai/background.ts`), reminders, and marks dead runs. |
| `scheduler` (`server/scheduler.ts`) | Writes the recurring schedules into Redis (reminders every 5 minutes, dead runs every minute), then exits. |

Run it locally (needs Redis):

```bash
REDIS_URL=redis://localhost:6379 bun run server:api
REDIS_URL=redis://localhost:6379 bun run server:worker
REDIS_URL=redis://localhost:6379 bun run server:scheduler
```

Deploy on your own machine with Docker Compose (api, worker, scheduler, Redis and Caddy for HTTPS):

```bash
cd deploy
cp server.env.example server.env   # fill in the values
docker compose up -d --build
```

Point an A record for `api.timeo.ordinity.com` at the machine, then set `TIMEO_API_URL` on Vercel.

### Users' own Claude keys

Settings → Assistant lets each user add their own Claude API key. The key goes to the server once,
is checked with Claude, then stored encrypted with AES-256-GCM (`src/lib/ai/keys.ts`) under
`AI_KEY_ENCRYPTION_KEY`, with the user id bound in. Only the server can decrypt it, only to call
Claude, and no response ever includes it: apps see the last 4 characters. Runs on a user's own key
get higher hourly and daily caps; users without one use the app's key (`AI_APP_KEY_FALLBACK=off`
turns that off).

### Speed and offline

- Functions run in Mumbai (`vercel.json` → `regions: ["bom1"]`), next to the Turso database.
- The service worker keeps a snapshot of every page you visit in IndexedDB. Opening the app shows
  the last copy instantly (no cold start), fetches a fresh one in the background, then refreshes the
  data in place. A small "Updated X ago · Refresh" pill shows while you're looking at a saved copy.
- Visited screens stay in the in-memory router cache for 5 minutes (`staleTimes`), so tab switches
  are instant; any change you make refreshes them. Pull down at the top of a page to refresh.

### Database

Schema lives in `src/db/schema.ts`. After changing it:

```bash
bun run db:generate   # writes a new SQL migration to drizzle/
bun run db:migrate    # applies it
```

## Deploy (Vercel)

1. Import the GitHub repo in Vercel (framework preset: Next.js).
2. Add `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, and `TIMEO_API_URL` (or `ANTHROPIC_API_KEY` to run
   Timi on Vercel without the server) as environment variables.
3. Deploy. Migrations are already applied to the database; run `npm run db:migrate` locally after
   future schema changes (`bun run db:migrate`).

Without the Timeo server, a Timi run can take up to 4 minutes; `/api/assistant/runs` sets
`maxDuration = 300`.

## Install

Timeo is a full PWA (manifest with screenshots and shortcuts, offline fallback, push).

- **iPhone / iPad:** Safari → Share → *Add to Home Screen*.
- **Android:** Chrome shows *Install app*; Settings → App → Install also works.
- **Desktop (Chrome, Edge):** the install icon in the address bar, or Settings → Install.

## Project layout

```
src/
  app/(auth)/        login, signup
  app/(app)/         Today, Plan, Goals, Fitness, Review, Settings (tab bar shell)
  app/(focus)/       full-screen focus timer
  actions/           shared server actions (tasks, blocks, health, AI)
  app/(assistant)/   full-screen AI assistant
  components/ui/     design system primitives
  components/ai-elements/, components/shadcn/   shadcn AI Elements (themed to Timeo tokens)
  components/forms/  shared bottom sheets (task, block, meal, weigh-in)
  db/                Drizzle schema and client
  lib/               dates, auth, coach, AI (catalog, provider routing, tools), fitness helpers
```

See `AGENTS.md` for code conventions.
