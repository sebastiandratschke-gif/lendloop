# LendLoop – Neighborhood Tool Sharing

Platform for lending and borrowing tools within a neighborhood.
**LendLoop** connects tool owners with neighbors who want to borrow
something – instead of buying it.

> Take-home assignment – **fully implemented**:
> 1. Project structure & Docker setup (Next.js, Clerk, Convex, n8n)
> 2. Convex data model, strict RBAC & HMAC-secured n8n integration
> 3. Minimalist UI, exportable n8n workflows & documentation
>
> **For seamless handoffs:** `AGENTS.md` contains the current project
> state, non-obvious decisions (Convex 1.52, Clerk Core 3, Next 16,
> React Compiler lint), pitfalls and the remaining manual steps.

## Tech Stack

| Area        | Technology                                     |
| ----------- | ---------------------------------------------- |
| Frontend    | Next.js 16 (App Router), TypeScript, Tailwind CSS 4 |
| Auth        | Clerk (`@clerk/nextjs`)                        |
| Backend/DB  | Convex (Queries, Mutations, HTTP Actions)      |
| Automation  | n8n via Docker (cron jobs, reminder webhooks)  |

## Architecture

```mermaid
flowchart LR
    U[Browser / Next.js 16 UI] -->|Clerk JWT| C[Clerk]
    U -->|Realtime Queries + Mutations| CV[(Convex)]
    CV -->|HMAC-signed webhook<br/>POST /webhook/loan-event| N8N[n8n Docker]
    N8N -->|HMAC-signed<br/>GET /overdue-loans<br/>POST /reminder-writeback| CV
    N8N -->|Email / Slack / Webhook| EXT[Notification targets]
```

```
+------------------+       Clerk-JWT       +------------------+
|  Next.js (App)   | <-------------------- |      Clerk       |
|  Convex Client   |                        +------------------+
+--------+---------+
         | Realtime-Queries / Mutations (RBAC in Convex)
+--------v---------+   HMAC-signed webhooks     +------------------+
|      Convex      | <------------------------> |    n8n (Docker)  |
|  DB + functions  |   GET /overdue-loans       |  Cron + Reminder |
|  + HTTP actions  |   POST /reminder-writeback +------------------+
+------------------+
```

**Why this split?**

- **RBAC lives entirely in Convex** (server-side, before every
  read/write). The UI is presentation only – even a manipulated client
  cannot read or change foreign data.
- **n8n never talks to the database directly**, only through the two
  minimal, signed HTTP endpoints. The automation stays replaceable and
  data ownership stays with Convex.
- **Bidirectional HMAC signing** ensures that neither forged webhooks
  reach n8n nor unauthorized requests reach Convex.

## Directory Structure

```
LendLoop-Fluence/
├── convex/                  # Convex backend
│   ├── schema.ts            # Data model (users, tools, loans, automationLogs)
│   ├── auth.config.ts       # Clerk JWT validation (issuer)
│   ├── convex.config.ts     # Environment variable declarations (typed via env.*)
│   ├── auth.ts              # Auth/RBAC helpers (requireUser, assertAdmin, ...)
│   ├── hmac.ts              # HMAC-SHA256 + constant-time compare
│   ├── users.ts             # User queries/mutations (admin functions)
│   ├── tools.ts             # Tool queries/mutations (listPublic, ...)
│   ├── loans.ts             # Loan queries/mutations (+ webhook scheduling)
│   ├── automationLogs.ts    # Automation logs (RBAC-protected query)
│   ├── n8n.ts               # Outgoing, HMAC-signed webhooks
│   └── http.ts              # Incoming HTTP actions (cron job endpoints)
├── src/
│   ├── app/                 # App Router: landing page (/) + dashboard (/dashboard)
│   ├── components/          # PublicToolList, SyncUser, dashboard/* (6 tabs)
│   ├── lib/                 # UI types & formatting helpers
│   └── proxy.ts             # Clerk proxy (Next-16 convention, formerly middleware.ts)
├── n8n-workflows/           # Importable workflows + guide
│   ├── 01_request_notifications.json
│   ├── 02_overdue_reminders.json
│   └── 03_error_handler.json
├── docker-compose.yml       # n8n (port 5678, volume, Europe/Berlin)
├── .env.example             # Template of all environment variables
└── README.md
```

## Setup (Step by Step)

### 1. Prerequisites

- Node.js >= 18.18 (tested with Node 26), npm
- Docker Desktop
- Accounts: [Clerk](https://dashboard.clerk.com) and
  [Convex](https://dashboard.convex.dev)

### 2. Install dependencies

```bash
npm install
```

### 3. Environment variables

```bash
cp .env.example .env.local   # Next.js + Convex CLI (local)
cp .env.example .env         # Docker Compose (n8n)
```

Fill in both files:

- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` (Clerk dashboard -> API keys)
- `CLERK_JWT_ISSUER_DOMAIN` = frontend API URL of the Clerk app
  (e.g. `https://verb-noun-00.clerk.accounts.dev`)
- `N8N_SHARED_HMAC_SECRET` via: `openssl rand -hex 32`

> The bundled `.env`/`.env.local` contain **placeholder values** so the
> build runs immediately – replace them!

### 4. Start Convex (create deployment)

```bash
npx convex dev
```

On first start: log in, pick a team, create a new project `lendloop`.
The CLI writes `CONVEX_DEPLOYMENT` and `NEXT_PUBLIC_CONVEX_URL` to
`.env.local` automatically.

### 5. Connect Clerk with Convex

- In the **Clerk dashboard**, activate the Convex integration.
- Set `CLERK_JWT_ISSUER_DOMAIN` in `.env.local` (see step 3).
- The configuration lives in `convex/auth.config.ts` and is synced on
  the next `npx convex dev`.

### 6. Set Convex environment variables (cloud deployments)

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN "https://<your-app>.clerk.accounts.dev"
npx convex env set N8N_WEBHOOK_BASE_URL "http://localhost:5678"
npx convex env set N8N_SHARED_HMAC_SECRET "$(openssl rand -hex 32)"
```

(Locally, `convex dev` reads the values from `.env.local` automatically.)

### 7. Start n8n (Docker)

```bash
docker compose up -d
```

n8n is then reachable at http://localhost:5678. Workflows and
credentials live in the persistent volume `lendloop-n8n-data`.

### 8. Import the n8n workflows

The three ready-made workflows live in `n8n-workflows/` (details in
`n8n-workflows/README.md`):

1. Open n8n -> **Workflows -> Import from File**.
2. Import `01_request_notifications.json` and **activate** it
   (receives the Convex webhooks, verifies the HMAC signature).
3. Import and activate `02_overdue_reminders.json` (daily reminder cron
   job with idempotent writebacks + retry-on-fail).
4. Import `03_error_handler.json`, activate it and select it in the
   other workflows under Settings -> "Error Workflow".
5. Optionally set `N8N_NOTIFY_WEBHOOK_URL` / `N8N_ALERT_WEBHOOK_URL` in
   `.env` and run `docker compose up -d --force-recreate`.

### 9. Set up the first admin

In the Convex dashboard -> project `lendloop` -> `users` table -> set
the `role` of the desired document to `"admin"`. (There is deliberately
no bootstrap function that would allow self-escalation.)

### 10. Development

```bash
npm run dev          # Next.js at http://localhost:3000
npm run dev:convex   # Convex dev server (second terminal)
```

## User Interface (UI)

| Route        | Content                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------- |
| `/`          | Landing page: title & slogan ("Borrow what you need. Lend what you don't."), read-only public tool list (name + category only via `tools:listPublic`), Clerk sign-in button "Sign in to lend or borrow". |
| `/dashboard` | Server-side login guard (`auth()`), then 6 tabs (Admin tab only for role `admin`).          |

**Dashboard tabs:**

1. **All Tools** – overview with availability status, category filter
   (All / Power Tools / Garden / Kitchen / Camping / Other), trusted
   badge ("Trusted Lender") and inline form to borrow for a period.
2. **List a Tool** – form (name, category, condition, short description).
3. **My Listings** – edit, delete and toggle availability of own tools.
4. **My Requests** – status of all own loan requests plus the latest
   automation activity per loan (e.g. "Reminder sent 2 days ago"), read
   from `automationLogs`.
5. **Incoming Requests** – approve, reject or mark as returned requests
   for own tools.
6. **Admin** – remove arbitrary records (users/tools/loans), view all
   loans, mark lenders as "Trusted Lender". Visibility AND permissions
   are additionally enforced in Convex.

## Environment Variables (Overview)

| Variable                         | Purpose                                   | Required? | Set with                     |
| -------------------------------- | ----------------------------------------- | --------- | ---------------------------- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk (browser)                        | ✅       | `.env.local` / `.env`        |
| `CLERK_SECRET_KEY`               | Clerk (server/proxy)                      | ✅       | `.env.local` / `.env`        |
| `CLERK_JWT_ISSUER_DOMAIN`        | Convex: JWT issuer validation             | ✅       | `npx convex env set` + `.env.local` |
| `CONVEX_DEPLOYMENT`              | Convex CLI target (dev:/prod:)            | ✅ (auto)| set by `convex dev`          |
| `NEXT_PUBLIC_CONVEX_URL`         | Convex client (browser)                   | ✅       | set by `convex dev`          |
| `CONVEX_SITE_URL`                | Base URL of the HTTP actions (for n8n)    | ✅       | `.env.local` / `.env`        |
| `N8N_WEBHOOK_BASE_URL`           | Target for outgoing Convex webhooks       | ✅       | `npx convex env set` + `.env`|
| `N8N_SHARED_HMAC_SECRET`         | Shared HMAC secret (Convex <-> n8n)       | ✅       | `npx convex env set` + `.env`|
| `N8N_NOTIFY_WEBHOOK_URL`         | Notification target of the n8n workflows  | optional | `.env` (Docker)              |
| `N8N_ALERT_WEBHOOK_URL`          | Alert target of the error handler         | optional | `.env` (Docker)              |

## Data Model (convex/schema.ts)

| Table          | Fields (excerpt)                                                              |
| -------------- | ------------------------------------------------------------------------------ |
| `users`        | clerkId*, name, email, role (`user` \| `admin`), isTrustedLender              |
| `tools`        | ownerId, name, category*, condition, description, isAvailable                  |
| `loans`        | toolId, ownerId, borrowerId, startDate, endDate, status*, lastReminderAt?     |
| `automationLogs`| loanId, eventType, message, idempotencyKey* (deduplicated via atomic pre-check), createdAt |

\* = indexed. Categories: `Power Tools`, `Garden`, `Kitchen`,
`Camping`, `Other`. Statuses: `pending`, `approved`, `rejected`,
`returned`, `overdue`.

> **Note:** The category literals are a breaking schema change vs. the
> original German values – a fresh deployment is expected; existing
> data would need a migration script.

## RBAC (enforced IN Convex, not just in the UI)

| Action                                  | Public | User (owner) | User (borrower) | Admin |
| --------------------------------------- | :----: | :----------: | :-------------: | :---: |
| `tools:listPublic` (only _id/name/category) | ✅  | ✅         | ✅             | ✅   |
| `tools:get` / `tools:listMine`          | ❌     | ✅          | ✅              | ✅    |
| `tools:listAllDetailed` (with lender name & trusted badge) | ❌ | ✅ | ✅          | ✅    |
| `tools:create` / `tools:update`         | ❌     | ✅ (own)    | ❌              | ❌    |
| `tools:remove`                          | ❌     | ✅ (own)    | ❌              | ✅    |
| `loans:requestLoan`                     | ❌     | ❌ (own tool) | ✅ (other tools) | ✅  |
| `loans:approve/reject/markReturned`     | ❌     | ✅ (own)    | ❌              | ❌    |
| `loans:listIncoming(Detailed)`          | ❌     | ✅          | ❌              | ✅    |
| `loans:listOutgoing(Detailed)`          | ❌     | ❌          | ✅              | ✅    |
| `automationLogs:listForLoans`           | ❌     | ✅ (own)    | ✅ (own)        | ✅    |
| `loans:listAll` / `loans:removeLoan`    | ❌     | ❌          | ❌              | ✅    |
| `users:setTrustedLender` / `users:removeUser` | ❌ | ❌        | ❌              | ✅    |

Every function verifies the identity server-side via
`ctx.auth.getUserIdentity()` (Clerk JWT) and the role from the `users`
table. Data minimization: `tools:listPublic` returns exclusively `_id`,
`name` and `category` to signed-out visitors.

## n8n Integration

**Ready-made workflows:** `n8n-workflows/` contains three directly
importable workflows (01 Notifications, 02 Overdue Reminders,
03 Error Handler) – import guide in setup step 8 and in
`n8n-workflows/README.md`. No secrets are hard-coded in the JSON files.

### Outgoing: Convex -> n8n (`convex/n8n.ts`)

On `loan_requested`, `loan_approved`, `loan_rejected` and
`loan_returned`, an HMAC-signed webhook is sent via
`ctx.scheduler.runAfter(0, ...)` to
`N8N_WEBHOOK_BASE_URL/webhook/loan-event` (minimal payload, no emails
or descriptions):

- `X-LendLoop-Signature: HMAC_SHA256(secret, "<timestamp>.<body>")` (hex)
- `X-LendLoop-Timestamp: <unix ms>`

The n8n webhook node (`01_request_notifications.json`) verifies the
signature (constant-time, incl. 5-minute window) and responds 200/401.

### Incoming: n8n -> Convex (`convex/http.ts`, base `CONVEX_SITE_URL`)

| Endpoint                  | Purpose                                                      |
| ------------------------- | ------------------------------------------------------------ |
| `GET /overdue-loans`      | Daily cron job: returns overdue loans (HMAC over `GET\|/overdue-loans\|<ts>`) |
| `POST /reminder-writeback`| Writes reminder results back, strictly idempotent            |

Both verify signature + timestamp (+/- 5 minutes, replay protection).
The writeback accepts `eventType` = `reminder_sent` \| `loan_overdue`
and an `idempotencyKey` (e.g. `<loanId>-reminder-<YYYY-MM-DD>`).
**Idempotency mechanics:** the pre-check on `by_idempotencyKey` and the
insert run in a single atomic Convex mutation – Convex executes
mutations serially, so even parallel retries can never create duplicate
reminders/logs. `loan_overdue` additionally sets the loan to `overdue`.

### Creating the signature in n8n (Code node, JavaScript)

```js
const crypto = require('crypto');
const secret = $env.N8N_SHARED_HMAC_SECRET; // env var from .env (env_file)

// GET /overdue-loans:
const ts = Date.now().toString();
const sig = crypto
  .createHmac('sha256', secret)
  .update(`GET|/overdue-loans|${ts}`)
  .digest('hex');
// -> send as headers "X-LendLoop-Signature" / "X-LendLoop-Timestamp"

// POST /reminder-writeback:
const body = JSON.stringify({ loanId, eventType: 'reminder_sent',
  message: '...', idempotencyKey: `${loanId}-reminder-2026-12-19` });
const ts2 = Date.now().toString();
const sig2 = crypto.createHmac('sha256', secret)
  .update(`${ts2}.${body}`).digest('hex');
```

## Security Concept (Rationale)

- **RBAC in Convex (not just in the UI):** Every query/mutation checks
  identity (`ctx.auth.getUserIdentity()` via Clerk JWT) and the role
  from the `users` table. The client is presentation only – a
  manipulated browser cannot read or change foreign records.
- **Data minimization for the public:** `tools:listPublic` sends
  signed-out visitors exclusively `_id`, `name` and `category` – no
  ownerId, no names, no descriptions, no emails. The landing page is
  therefore safely public.
- **Minimal payloads to n8n:** Outgoing webhooks contain only the
  fields the automation needs (IDs, names, category, period, status) –
  no email addresses or descriptions.
- **Bidirectional HMAC-SHA256 signing:** All webhooks in both
  directions are signed with the shared `N8N_SHARED_HMAC_SECRET`
  (canonical strings + hex signature); comparison is constant-time.
  A 5-minute timestamp window additionally prevents replay attacks.
- **Idempotency instead of duplicates:** The reminder writeback
  deduplicates via `idempotencyKey` (pre-check + insert in one atomic
  mutation). n8n retries and double executions are therefore harmless.
- **No secrets in the repo:** `.env*` is gitignored; `.env.example`
  contains placeholders only. Docker receives secrets via `env_file`,
  Convex via `npx convex env set`. The n8n workflow JSONs contain no
  credentials.
- **Role/trusted markings** can only be changed through admin
  mutations (no client path, no self-escalation).

## Production Readiness – What We Would Change

1. **Rate limiting & brute-force protection**
   - Put a WAF/rate limiter (e.g. Cloudflare or an API gateway) in
     front of the HTTP actions and additionally protect the HMAC
     endpoints with IP allowlisting for the n8n instance.
   - Enable Clerk bot protection/MFA.
2. **Key management & rotation**
   - Store `N8N_SHARED_HMAC_SECRET` in a secret manager (e.g. Azure Key
     Vault / AWS Secrets Manager) and rotate it regularly.
   - Separate secrets and separate Convex/Clerk instances per
     environment (dev/staging/prod).
3. **Automation reliability (dead-letter queue)**
   - Persist n8n executions and move failed reminders into a queue
     (e.g. n8n + Redis/RabbitMQ); after N attempts escalate to humans
     (alert).
   - Monitor scheduled cron jobs (heartbeat: "Did the cron run today?").
4. **End-to-end monitoring & alerting**
   - Sentry (frontend + Convex functions) for error tracking.
   - Structured logging with request IDs across all components.
   - Metrics: request rate, webhook error rate, signature failures
     (indicator of attacks/misconfiguration), reminder throughput.
5. **GDPR deletion concept & data hygiene**
   - Deletion endpoints that cascade-remove or anonymize all personal
     data when a user is deleted (users, tools, loans, automationLogs);
     currently `users:removeUser` intentionally stays manual to preserve
     referential integrity.
   - Retention periods for automationLogs (e.g. 90 days) with automatic
     cleanup (Convex cron).
   - Export function (GDPR Art. 20) and records of processing.
6. **Testing & deployment**
   - Convex tests for RBAC paths (unauthorized calls must fail),
     end-to-end tests (Playwright) for the loan flow.
   - CI/CD with `convex deploy --cmd "npm run build"` and previews per
     PR; database backups (snapshot export) before major migrations.