import { v } from "convex/values";
import { env, internalAction } from "./_generated/server";
import { hmacSha256Hex } from "./hmac";
import { loanStatuses, toolCategories } from "./schema";

/**
 * Outgoing webhooks to n8n (e.g. on new loan request or status change).
 *
 * Security:
 * - Only the MINIMAL fields required for the automation are sent
 *   (no emails, descriptions or Clerk IDs).
 * - The JSON payload is signed with HMAC-SHA256 over
 *   "<timestamp>.<body>" and sent as headers:
 *     X-LendLoop-Signature: <hex signature>
 *     X-LendLoop-Timestamp: <unix ms>
 *   n8n verifies the signature with the same secret
 *   (N8N_SHARED_HMAC_SECRET).
 */

/** Allowed event types for outgoing webhooks. */
export const loanEventTypes = v.union(
  v.literal("loan_requested"),
  v.literal("loan_approved"),
  v.literal("loan_rejected"),
  v.literal("loan_returned")
);

/** Minimal payload for n8n (reused in loans.ts). */
export const loanEventArgs = {
  loanId: v.id("loans"),
  eventType: loanEventTypes,
  status: loanStatuses,
  toolId: v.id("tools"),
  toolName: v.string(),
  toolCategory: toolCategories,
  ownerId: v.id("users"),
  borrowerId: v.id("users"),
  startDate: v.number(),
  endDate: v.number(),
  timestamp: v.number(),
};

const WEBHOOK_PATH = "/webhook/loan-event";

export const notifyLoanEvent = internalAction({
  args: loanEventArgs,
  handler: async (_ctx, args) => {
    const body = JSON.stringify(args);
    const timestamp = Date.now().toString();
    const signature = await hmacSha256Hex(
      env.N8N_SHARED_HMAC_SECRET,
      `${timestamp}.${body}`
    );
    const baseUrl = env.N8N_WEBHOOK_BASE_URL.replace(/\/+$/, "");
    const response = await fetch(`${baseUrl}${WEBHOOK_PATH}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-LendLoop-Signature": signature,
        "X-LendLoop-Timestamp": timestamp,
      },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      // Throwing triggers automatic retries via the Convex scheduler
      throw new Error(
        `n8n webhook failed (HTTP ${response.status}): ${await response.text()}`
      );
    }
  },
});

