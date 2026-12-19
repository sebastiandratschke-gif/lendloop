import { AuthConfig } from "convex/server";
import { env } from "./_generated/server";

/**
 * Server-side validation of access tokens.
 * Convex verifies JWTs against the public keys of the Clerk issuer
 * domain (CLERK_JWT_ISSUER_DOMAIN).
 * After changes: run `npx convex dev` or `npx convex deploy`.
 */
export default {
  providers: [
    {
      domain: env.CLERK_JWT_ISSUER_DOMAIN,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
