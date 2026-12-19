import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Central data model of LendLoop.
 *
 * Tables:
 * - users           User profiles (synced from Clerk)
 * - tools           Tools in the lending pool
 * - loans           Loan records (request through return)
 * - automationLogs  Log of n8n automations. The idempotencyKey deduplicates
 *                   repeated webhook calls: pre-check + insert run in a
 *                   single atomic mutation (Convex serializes mutations),
 *                   so retries never create duplicate logs or reminders.
 */

// Shared, reusable validators (also used for function args).
// NOTE: These literals must match src/lib/types.ts exactly.
export const toolCategories = v.union(
  v.literal("Power Tools"),
  v.literal("Garden"),
  v.literal("Kitchen"),
  v.literal("Camping"),
  v.literal("Other")
);

export const loanStatuses = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("rejected"),
  v.literal("returned"),
  v.literal("overdue")
);

export const roles = v.union(v.literal("user"), v.literal("admin"));

export default defineSchema({
  users: defineTable({
    // Subject of the Clerk identity (identity.subject)
    clerkId: v.string(),
    name: v.string(),
    email: v.string(),
    role: roles,
    // Only admins may change this (users:setTrustedLender)
    isTrustedLender: v.boolean(),
  })
    .index("by_clerk_id", ["clerkId"])
    .index("by_email", ["email"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: toolCategories,
    condition: v.string(),
    description: v.string(),
    isAvailable: v.boolean(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"])
    .index("by_available", ["isAvailable"]),

  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    // Unix timestamps in milliseconds
    startDate: v.number(),
    endDate: v.number(),
    status: loanStatuses,
    lastReminderAt: v.optional(v.number()),
  })
    .index("by_owner", ["ownerId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_tool", ["toolId"])
    .index("by_status", ["status"]),

  automationLogs: defineTable({
    loanId: v.id("loans"),
    eventType: v.string(),
    message: v.string(),
    // Unique per event (e.g. "<loanId>-reminder-<YYYY-MM-DD>").
    // Idempotency: pre-check on by_idempotencyKey + insert run in ONE
    // atomic mutation - Convex executes mutations serially, so parallel
    // retries can never create duplicate logs or reminders.
    idempotencyKey: v.string(),
    createdAt: v.number(),
  })
    .index("by_idempotencyKey", ["idempotencyKey"])
    .index("by_loan", ["loanId"]),
});

