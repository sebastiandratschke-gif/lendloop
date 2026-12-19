import { defineApp } from "convex/server";
import { v } from "convex/values";

/**
 * Convex app configuration.
 *
 * All environment variables declared here are available in Convex
 * functions with full typing via `import { env } from
 * "./_generated/server"` and must be set before deploying:
 *   npx convex env set CLERK_JWT_ISSUER_DOMAIN "https://..."
 *   npx convex env set N8N_WEBHOOK_BASE_URL "http://localhost:5678"
 *   npx convex env set N8N_SHARED_HMAC_SECRET "$(openssl rand -hex 32)"
 * (Locally, the Convex CLI reads them from .env.local automatically.)
 */
const app = defineApp({
  env: {
    // Clerk issuer for JWT validation (see convex/auth.config.ts)
    CLERK_JWT_ISSUER_DOMAIN: v.string(),
    // n8n integration: outgoing webhooks + incoming HTTP actions
    N8N_WEBHOOK_BASE_URL: v.string(),
    N8N_SHARED_HMAC_SECRET: v.string(),
  },
});

export default app;
