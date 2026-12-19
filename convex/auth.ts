import { ConvexError } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

/**
 * Central authentication and RBAC helpers.
 *
 * The role (user | admin) and isTrustedLender live exclusively in the
 * Convex database (users table). Clients cannot set these fields
 * directly - only mutations with an explicit admin check
 * (users:setTrustedLender) may modify them.
 */

export type Role = "user" | "admin";

export type UserDoc = {
  _id: Id<"users">;
  _creationTime: number;
  clerkId: string;
  name: string;
  email: string;
  role: Role;
  isTrustedLender: boolean;
};

/**
 * Returns the signed-in user or null.
 * (Read-only operation - works in queries AND mutations.)
 */
export async function getCurrentUser(
  ctx: QueryCtx | MutationCtx
): Promise<UserDoc | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    return null;
  }
  return (
    (await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique()) ?? null
  );
}

/** Like getCurrentUser, but throws for signed-out visitors. */
export async function requireQueryUser(ctx: QueryCtx): Promise<UserDoc> {
  const user = await getCurrentUser(ctx);
  if (!user) {
    throw new ConvexError("Please sign in first.");
  }
  return user;
}

/**
 * Enforces a signed-in user in mutations and auto-provisions the users
 * document on first login (from the Clerk identity). Roles always
 * start as "user".
 */
export async function requireUser(ctx: MutationCtx): Promise<UserDoc> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError("Please sign in first.");
  }
  const existing = await ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
    .unique();
  if (existing) {
    return existing;
  }
  const userId = await ctx.db.insert("users", {
    clerkId: identity.subject,
    name: identity.name ?? "Unknown",
    email: identity.email ?? "",
    role: "user",
    isTrustedLender: false,
  });
  return (await ctx.db.get(userId))!;
}

export function isAdmin(user: UserDoc | null): user is UserDoc {
  return user !== null && user.role === "admin";
}

/** Throws unless the user is an admin (for admin queries/mutations). */
export function assertAdmin(user: UserDoc): void {
  if (!isAdmin(user)) {
    throw new ConvexError("This action is restricted to administrators.");
  }
}

