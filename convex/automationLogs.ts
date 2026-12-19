import { ConvexError, v } from "convex/values";
import { query } from "./_generated/server";
import { requireQueryUser } from "./auth";

/**
 * Automation logs (created by n8n through the reminder writeback).
 *
 * RBAC: Users only see logs for loans where they are the owner or the
 * borrower. Admins may fetch logs for arbitrary loans.
 */

/**
 * Returns all automation logs for the given loans, sorted by time
 * descending. Empty input -> empty result.
 */
export const listForLoans = query({
  args: {
    loanIds: v.array(v.id("loans")),
  },
  handler: async (ctx, args) => {
    const user = await requireQueryUser(ctx);
    if (args.loanIds.length === 0) {
      return [];
    }
    if (user.role !== "admin") {
      for (const loanId of args.loanIds) {
        const loan = await ctx.db.get(loanId);
        if (!loan) {
          throw new ConvexError("Loan not found.");
        }
        if (loan.ownerId !== user._id && loan.borrowerId !== user._id) {
          throw new ConvexError(
            "You are not allowed to view these automation logs."
          );
        }
      }
    }
    const logsPerLoan = await Promise.all(
      args.loanIds.map((loanId) =>
        ctx.db
          .query("automationLogs")
          .withIndex("by_loan", (q) => q.eq("loanId", loanId))
          .collect()
      )
    );
    return logsPerLoan
      .flat()
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

