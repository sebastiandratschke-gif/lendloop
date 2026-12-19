import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  assertAdmin,
  requireQueryUser,
  requireUser,
} from "./auth";

/**
 * User management.
 *
 * RBAC:
 * - Any signed-in user: read/sync own profile.
 * - Admin: view all profiles, mark lenders as "Trusted Lender"
 *   (isTrustedLender), remove profiles.
 */

/** Returns the profile of the currently signed-in user. */
export const getCurrent = query({
  args: {},
  handler: async (ctx) => {
    return await requireQueryUser(ctx);
  },
});

/**
 * Syncs name/email from the Clerk identity.
 * Called by the client after every login.
 */
export const syncUser = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new ConvexError("Please sign in first.");
    }
    const name = identity.name ?? user.name;
    const email = identity.email ?? user.email;
    if (name !== user.name || email !== user.email) {
      await ctx.db.patch(user._id, { name, email });
      return await ctx.db.get(user._id);
    }
    return user;
  },
});

/** Admin: list of all user profiles. */
export const listAll = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireQueryUser(ctx);
    assertAdmin(user);
    return await ctx.db.query("users").collect();
  },
});

/**
 * Admin: marks a lender as "Trusted Lender" (or removes the mark).
 * No self-escalation path for roles.
 */
export const setTrustedLender = mutation({
  args: {
    userId: v.id("users"),
    isTrusted: v.boolean(),
  },
  handler: async (ctx, args) => {
    const admin = await requireUser(ctx);
    assertAdmin(admin);
    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new ConvexError("User not found.");
    }
    await ctx.db.patch(args.userId, { isTrustedLender: args.isTrusted });
    return await ctx.db.get(args.userId);
  },
});

/** Admin: removes a user profile. */
export const removeUser = mutation({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const admin = await requireUser(ctx);
    assertAdmin(admin);
    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new ConvexError("User not found.");
    }
    await ctx.db.delete(args.userId);
  },
});

