import "server-only";
import { and, eq, ne } from "drizzle-orm";
import { account, session } from "@/db/schema";
import { getDb } from "../db";

/**
 * Pre-registration takeover guard.
 *
 * `accountLinking.requireLocalEmailVerified` is off, so a Google sign-in whose email matches an
 * existing password account links to it and marks the email verified. That is what lets an owner who
 * first made a password account move to Google. It also opens a trap: someone can register a
 * victim's email with a password of their own (the email is unverified, nothing proves it is theirs),
 * wait for the victim to sign in with Google, and then still hold a working password for the same
 * user (and, for an allowlisted address, the staff rights that come with it).
 *
 * Fix: the moment Google proves the address, the password that was set before the proof is
 * untrustworthy. It is deleted with every other session of the user; the Google session that was just
 * created stays. The person can set a new password with "Mot de passe oublié" (email proof).
 *
 * Only the sign-in that CREATED the Google link triggers it (Google account younger than a minute,
 * password account older). Linking Google from a signed-in session creates no new session, so the
 * password sign-in -> `/api/auth/complete-google-link` flow is not affected.
 */
const FRESH_LINK_MS = 60_000;

export async function dropUntrustedPasswordAfterGoogleLink(userId: string, keepSessionId: string): Promise<void> {
  const db = getDb();
  const rows = await db
    .select({ providerId: account.providerId, createdAt: account.createdAt })
    .from(account)
    .where(eq(account.userId, userId));
  const google = rows.find((r) => r.providerId === "google");
  const credentials = rows.filter((r) => r.providerId === "credential");
  if (!google || credentials.length === 0) return;
  if (Date.now() - google.createdAt.getTime() > FRESH_LINK_MS) return;
  if (!credentials.some((c) => c.createdAt < google.createdAt)) return;

  await db.transaction(async (tx) => {
    await tx.delete(account).where(and(eq(account.userId, userId), eq(account.providerId, "credential")));
    await tx.delete(session).where(and(eq(session.userId, userId), ne(session.id, keepSessionId)));
  });
}
