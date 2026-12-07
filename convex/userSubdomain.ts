import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { deriveBaseUsername } from "../lib/username";

/**
 * Ensures the user has a unique, DNS-safe `username` persisted on their
 * `users` record, derived from their signup name or email prefix.
 */
export async function ensureUserUsername(
  ctx: MutationCtx,
  userId: Id<"users">,
): Promise<string> {
  const user = await ctx.db.get(userId);
  if (!user) {
    return "user";
  }
  if (user.username && user.username.trim()) {
    return user.username;
  }

  const base = deriveBaseUsername(user);
  let candidate = base;
  let counter = 1;

  while (true) {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_username", (q) => q.eq("username", candidate))
      .first();
    if (!existing || existing._id === userId) {
      break;
    }
    candidate = `${base.slice(0, 56)}-${counter}`;
    counter++;
  }

  await ctx.db.patch(userId, { username: candidate });
  return candidate;
}

/**
 * Resolves the public subdomain username for a user in read-only queries,
 * falling back to their sanitized signup name/email if `username` was not yet backfilled.
 */
export function resolveAuthorUsername(
  user: Doc<"users"> | null,
): string | undefined {
  if (!user) return undefined;
  return deriveBaseUsername(user);
}
