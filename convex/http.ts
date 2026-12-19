import { httpRouter } from "convex/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import {
  env,
  httpAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { isValidTimestamp, verifyHmacSha256 } from "./hmac";

/**
 * Incoming HTTP actions (for the daily n8n cron job).
 *
 * Base URL: https://<deployment>.convex.site (CONVEX_SITE_URL)
 *
 * Security:
 * - Both endpoints strictly verify the HMAC-SHA256 signature using the
 *   shared secret (N8N_SHARED_HMAC_SECRET) and a fresh
 *   X-LendLoop-Timestamp (window +/- 5 minutes, replay protection).
 * - POST /reminder-writeback is strictly idempotent via the
 *   idempotencyKey in automationLogs: retries never create duplicate
 *   reminders/logs.
 *
 * Note: HTTP actions have no direct DB access. All reads/writes run
 * through the internal functions below via ctx.runQuery/ctx.runMutation
 * (system context).
 */

const http = httpRouter();

/** Allowed event types for the reminder writeback. */
const WRITEBACK_EVENT_TYPES = ["reminder_sent", "loan_overdue"] as const;
type WritebackEventType = (typeof WRITEBACK_EVENT_TYPES)[number];

function isWritebackEventType(value: unknown): value is WritebackEventType {
  return (
    typeof value === "string" &&
    (WRITEBACK_EVENT_TYPES as readonly string[]).includes(value)
  );
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Internal query: returns all overdue loans (status "approved" or
 * "overdue" with endDate in the past) including the minimal fields
 * required for the reminder (borrower name/email).
 */
export const getOverdueLoans = internalQuery({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const loadOverdueByStatus = async (status: "approved" | "overdue") =>
      await ctx.db
        .query("loans")
        .withIndex("by_status", (q) => q.eq("status", status))
        .filter((q) => q.lt(q.field("endDate"), now))
        .collect();

    const overdue = [
      ...(await loadOverdueByStatus("approved")),
      ...(await loadOverdueByStatus("overdue")),
    ];

    // Load reference data (tools & borrowers)
    const toolIds = [...new Set(overdue.map((l) => l.toolId))];
    const userIds = [
      ...new Set(overdue.flatMap((l) => [l.ownerId, l.borrowerId])),
    ];
    const tools = new Map<Id<"tools">, Doc<"tools">>();
    for (const id of toolIds) {
      const doc = await ctx.db.get(id);
      if (doc) {
        tools.set(id, doc);
      }
    }
    const users = new Map<Id<"users">, Doc<"users">>();
    for (const id of userIds) {
      const doc = await ctx.db.get(id);
      if (doc) {
        users.set(id, doc);
      }
    }

    return {
      generatedAt: now,
      overdueLoans: overdue.map((loan) => {
        const tool = tools.get(loan.toolId);
        const borrower = users.get(loan.borrowerId);
        return {
          loanId: loan._id,
          toolId: loan.toolId,
          toolName: tool?.name ?? "Unknown tool",
          ownerId: loan.ownerId,
          borrowerId: loan.borrowerId,
          borrowerName: borrower?.name ?? "Unknown",
          borrowerEmail: borrower?.email ?? null,
          startDate: loan.startDate,
          endDate: loan.endDate,
          status: loan.status,
          lastReminderAt: loan.lastReminderAt ?? null,
        };
      }),
    };
  },
});

// === TEIL 2 ===

/**
 * Internal mutation: idempotent reminder writeback.
 *
 * n8n reports the outcome of its reminder automation here
 * (e.g. "reminder_sent" or "loan_overdue").
 *
 * Idempotency: The idempotencyKey (e.g. "<loanId>-reminder-<date>")
 * is recorded in automationLogs. Pre-check and insert run in this
 * single atomic mutation - parallel retries can never create
 * duplicates.
 */
export const reminderWriteback = internalMutation({
  args: {
    loanId: v.id("loans"),
    eventType: v.union(
      v.literal("reminder_sent"),
      v.literal("loan_overdue")
    ),
    message: v.string(),
    idempotencyKey: v.string(),
  },
  handler: async (ctx, args) => {
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      return { ok: false as const, error: "loan_not_found" };
    }

    // 1) Idempotency pre-check: already processed? -> simply report OK
    const existingLog = await ctx.db
      .query("automationLogs")
      .withIndex("by_idempotencyKey", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey)
      )
      .unique();
    if (existingLog) {
      return {
        ok: true as const,
        skipped: true as const,
        reason: "duplicate_idempotency_key",
      };
    }

    // 2) Write the log (atomic together with the pre-check above)
    const createdAt = Date.now();
    await ctx.db.insert("automationLogs", {
      loanId: loan._id,
      eventType: args.eventType,
      message: args.message,
      idempotencyKey: args.idempotencyKey,
      createdAt,
    });

    // 3) Update the loan (exactly once, since the log insert succeeded)
    const patch: { lastReminderAt: number; status?: "overdue" } = {
      lastReminderAt: createdAt,
    };
    if (
      args.eventType === "loan_overdue" &&
      (loan.status === "approved" || loan.status === "overdue")
    ) {
      patch.status = "overdue";
    }
    await ctx.db.patch(loan._id, patch);

    return {
      ok: true as const,
      created: true as const,
      eventType: args.eventType,
      loanId: loan._id,
    };
  },
});

/**
 * GET /overdue-loans
 * Signature: HMAC_SHA256(secret, "GET|/overdue-loans|<timestamp>")
 */
http.route({
  path: "/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const timestamp = req.headers.get("X-LendLoop-Timestamp");
    const signature = req.headers.get("X-LendLoop-Signature");
    if (!isValidTimestamp(timestamp)) {
      return json(
        { error: "Missing, invalid, or expired X-LendLoop-Timestamp." },
        401
      );
    }
    if (!signature) {
      return json({ error: "Missing X-LendLoop-Signature." }, 401);
    }
    const canonical = `GET|/overdue-loans|${timestamp}`;
    const valid = await verifyHmacSha256(
      env.N8N_SHARED_HMAC_SECRET,
      canonical,
      signature
    );
    if (!valid) {
      return json({ error: "Invalid signature." }, 401);
    }
    return json(await ctx.runQuery(internal.http.getOverdueLoans, {}));
  }),
});

/**
 * POST /reminder-writeback
 * Signature: HMAC_SHA256(secret, "<timestamp>.<raw-body>")
 */
http.route({
  path: "/reminder-writeback",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const timestamp = req.headers.get("X-LendLoop-Timestamp");
    const signature = req.headers.get("X-LendLoop-Signature");
    if (!isValidTimestamp(timestamp)) {
      return json(
        { error: "Missing, invalid, or expired X-LendLoop-Timestamp." },
        401
      );
    }
    if (!signature) {
      return json({ error: "Missing X-LendLoop-Signature." }, 401);
    }
    const rawBody = await req.text();
    const canonical = `${timestamp}.${rawBody}`;
    const valid = await verifyHmacSha256(
      env.N8N_SHARED_HMAC_SECRET,
      canonical,
      signature
    );
    if (!valid) {
      return json({ error: "Invalid signature." }, 401);
    }

    // Strict body validation (manual checks instead of blind casts)
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return json({ error: "Invalid JSON body." }, 400);
    }
    if (typeof parsed !== "object" || parsed === null) {
      return json({ error: "Body must be a JSON object." }, 400);
    }
    const body = parsed as Record<string, unknown>;
    const { loanId, eventType, message, idempotencyKey } = body;

    if (typeof loanId !== "string" || loanId === "") {
      return json({ error: "loanId is missing or invalid." }, 400);
    }
    if (!isWritebackEventType(eventType)) {
      return json(
        { error: "eventType must be 'reminder_sent' or 'loan_overdue'." },
        400
      );
    }
    if (typeof idempotencyKey !== "string" || idempotencyKey.trim() === "") {
      return json({ error: "idempotencyKey is missing or empty." }, 400);
    }
    if (typeof message !== "string") {
      return json({ error: "message is missing or invalid." }, 400);
    }

    try {
      // The string is validated at runtime by the args validator
      // (v.id("loans")); the cast only satisfies TypeScript.
      const result = await ctx.runMutation(internal.http.reminderWriteback, {
        loanId: loanId as unknown as Id<"loans">,
        eventType,
        message,
        idempotencyKey: idempotencyKey.trim(),
      });
      if (!result.ok) {
        return json({ error: "Loan not found." }, 404);
      }
      return json(result);
    } catch (e) {
      return json(
        {
          error: `Invalid arguments: ${
            e instanceof Error ? e.message : "Unknown error"
          }`,
        },
        400
      );
    }
  }),
});

export default http;