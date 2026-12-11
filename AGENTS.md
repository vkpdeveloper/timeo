<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Timeo — project conventions

Timeo is a mobile-first PWA: 12-week seasons and goals (GPS: Goal, Plan, System), time blocking,
focus sessions, reviews, plus training (routines, weekly split, set logging) and nutrition.
Mobile UX comes first; desktop must work but is secondary.

## Stack
- Next.js 16 App Router with **Cache Components** on (`cacheComponents: true`). Read
  `node_modules/next/dist/docs/` before using an API you are unsure about.
- Drizzle ORM on Turso/libSQL. Schema: `src/db/schema.ts`. Client: `import { db, t } from "@/db"`.
  Change schema → `bun run db:generate` → `bun run db:migrate`. Never hand-edit `drizzle/`.
- Package manager: Bun (`bun install`, `bun add`, `bun.lock`). Don't add a package-lock.json.
- Tailwind v4, tokens in `src/app/globals.css` (`bg-surface`, `text-ink-2`, `border-line`, `bg-tint`, …).
- AI: Claude Haiku 5.5 at medium effort through `@anthropic-ai/sdk` (`src/lib/ai`). Never add another
  model SDK. Tools are zod schemas made with `tool()` from `src/lib/ai/define-tool.ts`; `claude.ts` turns
  them into Anthropic tools. The tool loop is in `background.ts`. Runs are stored in `ai_commands` and
  notify via Web Push. They run only on the Timeo server's worker, on the user's own key: there is no
  app-wide key, and every AI feature must check `hasUserKey` and skip users without one. The `ai` package is kept only for UI types in `components/ai-elements`.
- Timeo server: `server/` (Bun, Hono, BullMQ on Redis), deployed with `deploy/`. It imports `src/` code,
  so code it uses must not import `next/*` or React: use `@/lib/session` (not `@/lib/auth`) for users.
- Users' Claude keys (`user_ai_keys`) are sealed with AES-256-GCM and only ever opened on the server.
  Never return a key, log it, or put it in an export; apps get `last4` only.
- Email: Resend (`src/lib/email.ts`), from `updates@ordinity.com`. `RESEND_API_KEY` is server only; links use
  `APP_URL` (https://timeo.ordinity.com), never request headers. Password reset links last 10 minutes, single use.
- Offline/speed: `public/sw.js` serves IndexedDB page snapshots (stale-while-revalidate) and caches
  static assets; `src/components/shell/sw-register.tsx` refreshes data when the fresh copy arrives.

## Data rules
- Days are `"YYYY-MM-DD"` strings in the user's timezone (`user.today`); times of day are minutes
  from midnight; instants are unix ms. Helpers live in `src/lib/dates.ts`.
- Every query filters by `userId`. Every server action starts with `const user = await requireUser()`
  and checks ownership (`ownGoalId`, `ownTaskId` in `src/lib/queries.ts`).
- Mutations are server actions (`"use server"` files) ending with `refresh()` from `next/cache`.
  Shared actions: `src/actions/{tasks,blocks,health,context}.ts`. Feature actions sit next to the route.
- Exercise library: `src/lib/exercise-catalog*.{ts,json}` (free-exercise-db, built by
  `scripts/exercise-catalog.mjs`); photos in the `timeo-exercises` R2 bucket. `exercises.catalogId`
  links a user's exercise to an entry; `catalogIdFor(name)` links new ones by exact name.

## Page pattern (Cache Components)
Request data (cookies, DB) must render inside `<Suspense>`. Pages keep a static shell and stream content:

```tsx
export default function Page(props: PageProps<"/goals/[id]">) {
  return (
    <Suspense fallback={<GoalSkeleton />}>
      <GoalContent params={props.params} />
    </Suspense>
  );
}
async function GoalContent({ params }: { params: PageProps<"/goals/[id]">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  ...
}
```

## UI rules
- Use the primitives in `src/components/ui` (`PageHeader`, `SubHeader`, `Section`, `Card`, `Row`,
  `EmptyState`, `ProgressRing`, `StatusPill`, `Sheet`, `Button`, `Field`, `Input`, `Segmented`,
  `PillPicker`, `Stepper`, `CheckCircle`, `DatePicker`, `TimePicker`) and shared sheets in
  `src/components/forms/sheets.tsx`. Never use native `<input type="date|time">`.
- Forms open in bottom `Sheet`s. Touch targets ≥ 44px. Inputs are 16px (no iOS zoom).
- Minimal and calm: one accent, hairline borders, generous spacing, `display` serif only for big titles
  and hero numbers, `tnum` for numbers (`tnum-live` for counters that tick). Colours for goals/routines come from `src/lib/colors.ts`.
- Copy is short and plain. No exclamation marks, no filler.
