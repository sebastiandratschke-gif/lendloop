<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

---

# LendLoop — Handoff / Project State

> As of: 19.12.2026 — **all three assignment steps are implemented and build cleanly.** The entire project (UI copy, backend error messages, config file comments, all docs) is in English, matching the Fluence briefing. Same day: real Clerk test keys entered in `.env.local`, dev server restarted and verified (`GET / → HTTP 200`), git repository initialized and pushed to GitHub.

## 1. What is LendLoop?

Neighborhood tool-sharing platform (take-home assignment): lend and
borrow tools with role-based access, Clerk login, Convex backend and
n8n automation (notifications + daily overdue reminders) incl. HMAC
signing and idempotency.

## 2. Stack & Versions (as of today)

| Building block | Version / Tech                                              |
| -------------- | ------------------------------------------------------------ |
| Frontend       | Next.js **16.5.3** (App Router, Turbopack), React 19.3.1, TypeScript 5, Tailwind CSS 4.3.3 |
| Auth           | `@clerk/nextjs` **7.15.3** (Core 3!)                         |
| Backend        | `convex` **1.52.0** (schema, queries/mutations, HTTP actions) |
| Automation     | n8n via Docker (`docker.n8n.io/n8nio/n8n:latest`, port 5678) |

## 3. Validation status (last run all green)

- `npm run build` ✅ (routes `/` and `/dashboard` dynamic, proxy active)
- `npx tsc --noEmit` ✅
- `npm run lint` ✅ (0 errors)
- All 3 workflow JSONs in `n8n-workflows/` ✅ valid JSON
- `docker compose config` ✅
- No German leftovers in `src/`, `convex/` or the config files ✅
- Dev server restarted + `GET /` → HTTP 200 verified (19.12.2026) ✅
- n8n reachable on port 5678 via local `npx n8n`; Docker Desktop not
  running (compose stack not started) — 19.12.2026

## 4. File map

- **Backend** `convex/`: `schema.ts` (4 tables + validators),
  `auth.ts` (RBAC helpers), `hmac.ts`, `users.ts`, `tools.ts`,
  `loans.ts`, `automationLogs.ts`, `n8n.ts` (outgoing webhooks),
  `http.ts` (GET /overdue-loans, POST /reminder-writeback),
  `convex.config.ts` + `auth.config.ts` (Clerk JWT issuer).
- **UI** `src/`: `app/page.tsx` (landing page, `auth()` instead of
  SignedIn/SignedOut), `app/dashboard/` (server guard + 6 tabs in
  `components/dashboard/`), `components/PublicToolList.tsx`,
  `components/SyncUser.tsx`, `lib/types.ts` + `lib/format.ts`,
  `proxy.ts` (Clerk), `components/ConvexClientProvider.tsx`.
- **Automation** `n8n-workflows/`: 01 Notifications, 02 Overdue
  Reminders, 03 Error Handler (+ own README).
- **Ops**: `docker-compose.yml`, `.env.example` (template),
  `.env` (placeholders! -> section 7), `.env.local` (real Clerk test
  keys since 19.12.2026, see section 7), `README.md`.
  **Git:** repository initialized on 19.12.2026, branch `main`,
  remote `origin` =
  `https://github.com/sebastiandratschke-gif/lendloop.git` (pushed).
  Initial commit `e082926` (feat: platform), followed by docs/handoff
  commits; HEAD tracks `origin/main`, working tree clean.
  Secrets stay local: `.env*` is gitignored (only `.env.example` is
  committed).

## 5. CRITICAL: Non-obvious decisions & pitfalls

These points caused failures during the build - do NOT "fix" them, they
are intentional or framework reality:

1. **Convex 1.52 has a new HTTP API:**
   - `httpRouter` comes from **`convex/server`** (no longer `convex/http`).
   - HTTP actions have **no `ctx.db` access** anymore. The handler gets
     a `GenericActionCtx`; DB access runs through `ctx.runQuery`/
     `ctx.runMutation` on internal functions (`internalQuery`/
     `internalMutation` in the same `http.ts`).
   - `.unique()` indexes **no longer exist**. The writeback idempotency
     uses pre-check + insert in one atomic mutation (Convex serializes
     mutations - race-free).
2. **`convex/_generated/` was created by hand** (in the exact official
   CLI format, incl. runtime stub `api.js` with `anyApi`), because
   `npx convex codegen` aborts without an active deployment/login. The
   first `npx convex dev` overwrites the files - that's fine.
   **`api.d.ts` must be manually extended for new function modules**
   (otherwise no `api.<module>` in the client).
3. **Clerk Core 3:** `<SignedIn>`/`<SignedOut>` no longer exist -> use
   async `auth()` from `@clerk/nextjs/server` in server components.
   `SignInButton` renders its own `<button>` - never pass a nested
   button as children (use a span).
4. **Next 16:**
   - `middleware.ts` is deprecated -> now **`proxy.ts`** (same Clerk
     middleware structure).
   - Routes with dynamic data access (`auth()`) need
     **`export const instant = false`**, otherwise
     "blocking-prerender-dynamic" build error.
   - `LayoutProps<"/">` (typed routes) was not resolvable without a
     build -> replaced with an explicit type in `layout.tsx`.
5. **React Compiler lint (`react-hooks/purity` etc.):**
   - No impure `useState` initializers (`Date.now()` forbidden).
   - No `setState` in `useEffect` (`set-state-in-effect`).
   - `Date.now()`/computations belong in **JSX event handlers**
     (pattern in `AllToolsTab.tsx`: inline `onClick`).
6. **Path aliases:** `@/*` -> `src/*` and **`@convex/*` -> `convex/*`**
   (tsconfig.json). UI code imports `api` as `@convex/_generated/api`.
7. **Secrets status (19.12.2026):** `.env.local` now holds the real
   Clerk test keys for app **`viable-swine-4807`**,
   `N8N_SHARED_HMAC_SECRET=lendloop-super-secret-hmac-key-2027` (fixed
   string, NOT openssl-generated) and
   `CONVEX_SITE_URL=https://convex.site` (generic domain, set on
   explicit user request). `CLERK_JWT_ISSUER_DOMAIN` is still the
   placeholder — must become
   `https://viable-swine-4807.clerk.accounts.dev` (decoded from the
   publishable key). `.env` (n8n container) still has placeholders.
   `.env*` is gitignored, `.env.example` is committed.
8. **Convex env:** the `N8N_*` variables are declared in
   `convex/convex.config.ts` and available in functions typed via `env`
   from `_generated/server` (not `process.env`).
9. **HMAC canon** (Convex <-> n8n):
   - Outgoing POST: `HMAC(secret, "<timestamp>.<json-body>")`
   - GET `/overdue-loans`: `HMAC(secret, "GET|/overdue-loans|<timestamp>")`
   - Incoming POST writeback: `HMAC(secret, "<timestamp>.<raw-body>")`
   - Always headers `X-LendLoop-Signature` + `X-LendLoop-Timestamp`,
     window ±5 min. The n8n code nodes in the workflow JSONs implement
     exactly this canon - change BOTH sides together!
10. **Conventions:** English UI copy and English `ConvexError` messages
    in the backend (matching the Fluence briefing). All config file
    comments (`.env*`, `docker-compose.yml`) are English too; date
    formatting uses the `en-US` locale (`src/lib/format.ts`). Categories
    are `Power Tools`, `Garden`, `Kitchen`, `Camping`, `Other` and must
    match between `convex/schema.ts` and `src/lib/types.ts`.
    **The category literals are a breaking schema change** vs. the
    original German values - a fresh deployment is expected; existing
    data would need a migration script. UI mutation errors are shown as
    `err.message`.

## 6. Useful commands

```bash
npm run dev            # Next.js dev server (port 3000)
npm run dev:convex     # Convex dev server (regenerates _generated/)
npm run build          # production build (Turbopack)
npm run lint           # ESLint (React Compiler rules!)
npm run typecheck      # tsc --noEmit
docker compose up -d   # start n8n (port 5678)
```

## 7. Remaining manual steps (one-time, see README)

1. Secrets — `.env.local` partially done on 19.12.2026 (real Clerk
   test keys for app `viable-swine-4807`, HMAC secret,
   `CONVEX_SITE_URL`). Still open there:
   `CLERK_JWT_ISSUER_DOMAIN` → `https://viable-swine-4807.clerk.accounts.dev`.
   `.env` (n8n container) still needs real values (HMAC secret via
   `openssl rand -hex 32`).
2. Convex deployment already exists (19.12.2026): `.env.local` holds
   `CONVEX_DEPLOYMENT=dev:frugal-raven-100` (team:
   sebastiandratschke, project: lendloop-fluence) and
   `NEXT_PUBLIC_CONVEX_URL`. Verify schema + functions are pushed
   via `npx convex dev` (regenerates `_generated/`).
3. Set Convex env: `CLERK_JWT_ISSUER_DOMAIN`, `N8N_WEBHOOK_BASE_URL`,
   `N8N_SHARED_HMAC_SECRET`.
4. Set up an admin: Convex dashboard -> `users` -> `role: "admin"`
   (deliberately no bootstrap function).
5. n8n currently runs locally via `npx n8n` on port 5678 (Docker
   Desktop not running, 19.12.2026). Compose stack: `docker compose
   up -d` -> import & activate the 3 workflows (details in
   `n8n-workflows/README.md`).
6. Clerk dashboard: activate the Convex integration.

## 8. Possible next steps

- **Tests:** Convex tests for RBAC paths, Playwright E2E for the loan
  flow (sketched under "Production Readiness" in the README).
- **Real email delivery** in workflows 01/02 (email node instead of
  HTTP endpoint; `borrowerEmail` is present in the GET response).
- **GDPR deletion concept** (cascade deletion on `users:removeUser`),
  retention periods for `automationLogs` via Convex cron.
- **Rate limiting/IP allowlisting** in front of the HTTP actions, key
  rotation, monitoring/alerting.
- Update Convex `api.d.ts` after each new function module (see 5.2).

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->
