import { ConvexError, v } from "convex/values";
import type { ObjectType } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { assertAdmin, requireQueryUser, requireUser } from "./auth";
import { loanEventArgs } from "./n8n";

/**
 * Loan records.
 *
 * RBAC:
 * - User (borrower): may request loans for other users' available tools
 *   and view their own requests.
 * - User (owner):   may approve, reject and mark as returned requests for
 *   their OWN tools; sees incoming requests.
 * - Admin: may view all loans and remove any record.
 */

type LoanEventPayload = ObjectType<typeof loanEventArgs>;

/** Loads multiple tool documents (Map: Id -> Doc). */
async function loadToolsByIds(
  ctx: QueryCtx,
  ids: Id<"tools">[]
): Promise<Map<Id<"tools">, Doc<"tools">>> {
  const map = new Map<Id<"tools">, Doc<"tools">>();
  for (const id of ids) {
    const doc = await ctx.db.get(id);
    if (doc) {
      map.set(id, doc);
    }
  }
  return map;
}

/** Loads multiple user documents (Map: Id -> Doc). */
async function loadUsersByIds(
  ctx: QueryCtx,
  ids: Id<"users">[]
): Promise<Map<Id<"users">, Doc<"users">>> {
  const map = new Map<Id<"users">, Doc<"users">>();
  for (const id of ids) {
    const doc = await ctx.db.get(id);
    if (doc) {
      map.set(id, doc);
    }
  }
  return map;
}

/**
 * Schedules the HMAC-signed webhook to n8n.
 * Convex runs the action outside the mutation; on failure (e.g. n8n
 * unreachable) it is retried automatically with backoff.
 */
async function scheduleLoanWebhook(
  ctx: MutationCtx,
  payload: LoanEventPayload
): Promise<void> {
  await ctx.scheduler.runAfter(0, internal.n8n.notifyLoanEvent, payload);
}

/** Borrower: request a loan for another user's available tool. */
export const requestLoan = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.number(),
    endDate: v.number(),
  },
  handler: async (ctx, args) => {
    const borrower = await requireUser(ctx);
    if (!Number.isFinite(args.startDate) || !Number.isFinite(args.endDate)) {
      throw new ConvexError("Start and end dates must be valid timestamps.");
    }
    if (args.endDate <= args.startDate) {
      throw new ConvexError("End date must be after start date.");
    }
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new ConvexError("Tool not found.");
    }
    if (tool.ownerId === borrower._id) {
      throw new ConvexError("You cannot borrow your own tool.");
    }
    if (!tool.isAvailable) {
      throw new ConvexError("This tool is currently unavailable.");
    }
    // Overlap check: no active request/loan within the period
    const overlapping = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", args.toolId))
      .filter((q) => {
        const isActive = q.or(
          q.eq(q.field("status"), "pending"),
          q.eq(q.field("status"), "approved"),
          q.eq(q.field("status"), "overdue")
        );
        const overlapsPeriod = q.and(
          q.lt(q.field("startDate"), args.endDate),
          q.gt(q.field("endDate"), args.startDate)
        );
        return q.and(isActive, overlapsPeriod);
      })
      .first();
    if (overlapping) {
      throw new ConvexError(
        "There is already an active request or loan for this period."
      );
    }
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      ownerId: tool.ownerId,
      borrowerId: borrower._id,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
    });
    await scheduleLoanWebhook(ctx, {
      loanId,
      eventType: "loan_requested",
      status: "pending",
      toolId: tool._id,
      toolName: tool.name,
      toolCategory: tool.category,
      ownerId: tool.ownerId,
      borrowerId: borrower._id,
      startDate: args.startDate,
      endDate: args.endDate,
      timestamp: Date.now(),
    });
    return loanId;
  },
});

// === TEIL 2 ===

/** Owner: approve a request for ONE of their own tools. */
export const approve = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("Loan not found.");
    }
    if (loan.ownerId !== user._id) {
      throw new ConvexError("Only the tool owner can approve requests.");
    }
    if (loan.status !== "pending") {
      throw new ConvexError("Only pending requests can be approved.");
    }
    const tool = await ctx.db.get(loan.toolId);
    if (!tool) {
      throw new ConvexError("Tool not found.");
    }
    await ctx.db.patch(args.loanId, { status: "approved" });
    // Block the tool while it is on loan
    await ctx.db.patch(tool._id, { isAvailable: false });
    await scheduleLoanWebhook(ctx, {
      loanId: loan._id,
      eventType: "loan_approved",
      status: "approved",
      toolId: tool._id,
      toolName: tool.name,
      toolCategory: tool.category,
      ownerId: loan.ownerId,
      borrowerId: loan.borrowerId,
      startDate: loan.startDate,
      endDate: loan.endDate,
      timestamp: Date.now(),
    });
    return await ctx.db.get(args.loanId);
  },
});

/** Owner: reject a request for ONE of their own tools. */
export const reject = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("Loan not found.");
    }
    if (loan.ownerId !== user._id) {
      throw new ConvexError("Only the tool owner can reject requests.");
    }
    if (loan.status !== "pending") {
      throw new ConvexError("Only pending requests can be rejected.");
    }
    await ctx.db.patch(args.loanId, { status: "rejected" });
    const tool = await ctx.db.get(loan.toolId);
    await scheduleLoanWebhook(ctx, {
      loanId: loan._id,
      eventType: "loan_rejected",
      status: "rejected",
      toolId: loan.toolId,
      toolName: tool?.name ?? "Unknown tool",
      toolCategory: tool?.category ?? "Other",
      ownerId: loan.ownerId,
      borrowerId: loan.borrowerId,
      startDate: loan.startDate,
      endDate: loan.endDate,
      timestamp: Date.now(),
    });
    return await ctx.db.get(args.loanId);
  },
});

// === TEIL 3 ===

/** Owner: mark a loan as returned (also works for "overdue"). */
export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("Loan not found.");
    }
    if (loan.ownerId !== user._id) {
      throw new ConvexError("Only the owner can confirm the return.");
    }
    if (loan.status !== "approved" && loan.status !== "overdue") {
      throw new ConvexError(
        "Only approved or overdue loans can be marked as returned."
      );
    }
    await ctx.db.patch(args.loanId, { status: "returned" });
    // Release the tool again
    await ctx.db.patch(loan.toolId, { isAvailable: true });
    const tool = await ctx.db.get(loan.toolId);
    await scheduleLoanWebhook(ctx, {
      loanId: loan._id,
      eventType: "loan_returned",
      status: "returned",
      toolId: loan.toolId,
      toolName: tool?.name ?? "Unknown tool",
      toolCategory: tool?.category ?? "Other",
      ownerId: loan.ownerId,
      borrowerId: loan.borrowerId,
      startDate: loan.startDate,
      endDate: loan.endDate,
      timestamp: Date.now(),
    });
    return await ctx.db.get(args.loanId);
  },
});

/** Owner: incoming requests for their own tools. */
export const listIncoming = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireQueryUser(ctx);
    return await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();
  },
});

/** Owner: incoming requests incl. borrower & tool names (UI). */
export const listIncomingDetailed = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireQueryUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();
    const toolIds = [...new Set(loans.map((l) => l.toolId))];
    const borrowerIds = [...new Set(loans.map((l) => l.borrowerId))];
    const tools = await loadToolsByIds(ctx, toolIds);
    const borrowers = await loadUsersByIds(ctx, borrowerIds);
    return loans.map((l) => ({
      ...l,
      toolName: tools.get(l.toolId)?.name ?? "Unknown tool",
      borrowerName: borrowers.get(l.borrowerId)?.name ?? "Unknown",
    }));
  },
});

/** Borrower: own loan requests. */
export const listOutgoing = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireQueryUser(ctx);
    return await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .collect();
  },
});

/** Borrower: own requests incl. tool & lender names (UI). */
export const listOutgoingDetailed = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireQueryUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .collect();
    const toolIds = [...new Set(loans.map((l) => l.toolId))];
    const ownerIds = [...new Set(loans.map((l) => l.ownerId))];
    const tools = await loadToolsByIds(ctx, toolIds);
    const owners = await loadUsersByIds(ctx, ownerIds);
    return loans.map((l) => ({
      ...l,
      toolName: tools.get(l.toolId)?.name ?? "Unknown tool",
      ownerName: owners.get(l.ownerId)?.name ?? "Unknown",
      ownerIsTrustedLender: owners.get(l.ownerId)?.isTrustedLender ?? false,
    }));
  },
});

/** Admin: view all loan records. */
export const listAll = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireQueryUser(ctx);
    assertAdmin(user);
    return await ctx.db.query("loans").collect();
  },
});

/** Admin: remove any loan record. */
export const removeLoan = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    assertAdmin(user);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("Loan not found.");
    }
    await ctx.db.delete(args.loanId);
  },
});
