# Convex Backend of LendLoop

Overview of the Convex modules (functions & configuration).
All access rules (RBAC) are enforced server-side in these files -
the client has no special privileges whatsoever.

| File                | Content                                                              |
| ------------------- | -------------------------------------------------------------------- |
| `schema.ts`         | Data model: `users`, `tools`, `loans`, `automationLogs` + validators |
| `convex.config.ts`  | Environment variable declarations (typed via `_generated/server`)    |
| `auth.config.ts`    | Clerk as JWT issuer (access token validation)                        |
| `auth.ts`           | Helpers: `getCurrentUser`, `requireUser`, `assertAdmin`, `isAdmin`   |
| `hmac.ts`           | HMAC-SHA256, constant-time comparison, timestamp validation          |
| `users.ts`          | Profile queries/mutations, admin: trusted-lender marking             |
| `tools.ts`          | `listPublic` (data minimization!), CRUD for owners only              |
| `loans.ts`          | Loan flow (request/approve/reject/return) + n8n webhooks             |
| `n8n.ts`            | Outgoing, HMAC-signed webhooks to n8n                                |
| `http.ts`           | HTTP actions `GET /overdue-loans`, `POST /reminder-writeback`        |

## Roles

- `user`: manage own tools, request other users' tools, handle requests
  for own tools.
- `admin`: view everything, remove any record, mark lenders as
  "Trusted Lender". (Setup: set the `role` of the user document to
  `"admin"` in the Convex dashboard.)

## Deployment

```bash
npx convex dev                # local development (regenerates _generated/)
npx convex deploy             # push to production
npx convex env set KEY VALUE  # set environment variables for the deployment
```

