import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { account, staffMembers } from "@/db/schema";
import type { StaffRole } from "@/lib/contracts/enums";
import { env } from "../env";
import { getDb } from "../db";

/**
 * Staff allowlist resolution. Staff rights come ONLY from an ACTIVE `staff_members` row whose
 * lowercase email equals the signed-in user's email. Two further conditions stop an attacker from
 * claiming an allowlisted address:
 *  - the user's email must be verified (a password sign-up with someone else's address is not), and
 *  - in production the user must have a linked Google account (staff sign-in is Google-only).
 * The development exception (`@dev.local` + both dev flags) is in `isDevStaffLoginAllowed`.
 */

export const DEV_STAFF_DOMAIN = "@dev.local";

/**
 * Dev-only staff login gate. Checked on the server with BOTH conditions, failing closed:
 * NODE_ENV must be exactly "development" AND ALLOW_DEV_STAFF_LOGIN=true (env.ts already forces the
 * flag to false when NODE_ENV=production).
 */
export function isDevStaffLoginAllowed(): boolean {
  try {
    return process.env.NODE_ENV === "development" && env.ALLOW_DEV_STAFF_LOGIN === true;
  } catch {
    return false;
  }
}

export type StaffRecord = {
  id: string;
  email: string;
  role: StaffRole;
  displayName: string;
  phone: string | null;
  vehicle: string | null;
};

export type StaffCandidate = { id: string; email: string; emailVerified: boolean };

export async function resolveActiveStaff(user: StaffCandidate): Promise<StaffRecord | null> {
  if (!user.emailVerified) return null;
  const email = user.email.trim().toLowerCase();
  const db = getDb();
  const [row] = await db
    .select()
    .from(staffMembers)
    .where(and(eq(staffMembers.email, email), eq(staffMembers.active, true)))
    .limit(1);
  if (!row) return null;

  const devOk = isDevStaffLoginAllowed() && email.endsWith(DEV_STAFF_DOMAIN);
  if (!devOk) {
    const [google] = await db
      .select({ one: sql<number>`1` })
      .from(account)
      .where(and(eq(account.userId, user.id), eq(account.providerId, "google")))
      .limit(1);
    if (!google) return null;
  }

  // First login (or a new user row after an account deletion): link the allowlist row.
  if (row.userId !== user.id) {
    await db.update(staffMembers).set({ userId: user.id }).where(eq(staffMembers.id, row.id));
  }
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    displayName: row.displayName,
    phone: row.phone,
    vehicle: row.vehicle,
  };
}

/** True when an ACTIVE allowlist row exists for this email (no user needed): used at the staff entry. */
export async function isEmailAllowlisted(email: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: staffMembers.id })
    .from(staffMembers)
    .where(and(eq(staffMembers.email, email.trim().toLowerCase()), eq(staffMembers.active, true)))
    .limit(1);
  return Boolean(row);
}

let ownerEnsured: Promise<void> | undefined;

/**
 * Ensures `OWNER_EMAIL` is an active admin (bootstrap / break-glass). Idempotent, once per instance.
 * Does nothing when the variable is empty (dev) or the database is unreachable (logged).
 */
export function ensureOwnerStaff(): Promise<void> {
  ownerEnsured ??= (async () => {
    try {
      const ownerEmail = env.OWNER_EMAIL?.trim().toLowerCase();
      if (!ownerEmail) return;
      await getDb()
        .insert(staffMembers)
        .values({ email: ownerEmail, role: "admin", active: true, displayName: "Administrateur" })
        .onConflictDoUpdate({
          target: staffMembers.email,
          set: { role: "admin", active: true },
          // Only touch the row when it is not already an active admin.
          setWhere: sql`${staffMembers.role} <> 'admin' or ${staffMembers.active} = false`,
        });
    } catch (err) {
      ownerEnsured = undefined;
      console.error("[auth] could not ensure the owner staff row:", err instanceof Error ? err.message : err);
    }
  })();
  return ownerEnsured;
}
