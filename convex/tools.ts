import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  assertAdmin,
  requireQueryUser,
  requireUser,
} from "./auth";
import { toolCategories } from "./schema";

/**
 * Tool catalog.
 *
 * RBAC:
 * - Public (signed out): ONLY _id, name and category - strict data
 *   minimization; no ownerId, owner names or descriptions ever leave
 *   the server for unauthenticated visitors.
 * - User: may create, edit and remove their OWN tools.
 * - Admin: may view all tools and remove any of them.
 */

/**
 * Public tool list for signed-out visitors.
 * Returns ONLY available tools with _id, name, category.
 */
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_available", (q) => q.eq("isAvailable", true))
      .collect();
    // Deliberate field selection: minimal & safe for the public
    return tools.map((t) => ({
      _id: t._id,
      name: t.name,
      category: t.category,
    }));
  },
});

/** Own tools (including unavailable ones) for signed-in users. */
export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireQueryUser(ctx);
    return await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();
  },
});

/**
 * Detail view for signed-in users (e.g. detail page).
 * Includes description/condition and public owner info, but NO email
 * addresses or Clerk IDs.
 */
export const get = query({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    await requireQueryUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new ConvexError("Tool not found.");
    }
    const owner = await ctx.db.get(tool.ownerId);
    return {
      ...tool,
      ownerName: owner?.name ?? "Unknown",
      ownerIsTrustedLender: owner?.isTrustedLender ?? false,
    };
  },
});

/** Admin: all tools including owner references. */
export const listAll = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireQueryUser(ctx);
    assertAdmin(user);
    return await ctx.db.query("tools").collect();
  },
});

/**
 * All tools for signed-in users (dashboard overview): availability,
 * owner name and trusted badge. NO email addresses or Clerk IDs.
 */
export const listAllDetailed = query({
  args: {},
  handler: async (ctx) => {
    await requireQueryUser(ctx);
    const tools = await ctx.db.query("tools").collect();
    const ownerIds = [...new Set(tools.map((t) => t.ownerId))];
    const owners = new Map<Id<"users">, Doc<"users">>();
    for (const id of ownerIds) {
      const doc = await ctx.db.get(id);
      if (doc) {
        owners.set(id, doc);
      }
    }
    return tools.map((t) => ({
      ...t,
      ownerName: owners.get(t.ownerId)?.name ?? "Unknown",
      ownerIsTrustedLender: owners.get(t.ownerId)?.isTrustedLender ?? false,
    }));
  },
});

// === TEIL 2 ===

/** User: list own tool (ownerId is set server-side). */
export const create = mutation({
  args: {
    name: v.string(),
    category: toolCategories,
    condition: v.string(),
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const name = args.name.trim();
    if (!name) {
      throw new ConvexError("Name must not be empty.");
    }
    return await ctx.db.insert("tools", {
      ownerId: user._id,
      name,
      category: args.category,
      condition: args.condition.trim(),
      description: args.description.trim(),
      isAvailable: true,
    });
  },
});

/** User: edit OWN tools only. */
export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: toolCategories,
    condition: v.string(),
    description: v.string(),
    isAvailable: v.boolean(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new ConvexError("Tool not found.");
    }
    if (tool.ownerId !== user._id) {
      throw new ConvexError("Only the owner can edit this tool.");
    }
    const name = args.name.trim();
    if (!name) {
      throw new ConvexError("Name must not be empty.");
    }
    await ctx.db.patch(args.toolId, {
      name,
      category: args.category,
      condition: args.condition.trim(),
      description: args.description.trim(),
      isAvailable: args.isAvailable,
    });
    return await ctx.db.get(args.toolId);
  },
});

/** User (owner only) or admin: remove a tool. */
export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new ConvexError("Tool not found.");
    }
    if (tool.ownerId !== user._id && user.role !== "admin") {
      throw new ConvexError("You are not allowed to remove this tool.");
    }
    // No deletion while active loans exist
    const activeLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", args.toolId))
      .filter((q) =>
        q.and(
          q.neq(q.field("status"), "returned"),
          q.neq(q.field("status"), "rejected")
        )
      )
      .collect();
    if (activeLoans.length > 0) {
      throw new ConvexError(
        "This tool has active loans and cannot be removed."
      );
    }
    await ctx.db.delete(args.toolId);
  },
});
