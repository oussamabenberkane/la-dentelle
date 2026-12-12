"use server";

import { and, count, eq, ne, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { refresh, updateTag } from "next/cache";
import {
  account,
  customerAddresses,
  customerContacts,
  customerNotes,
  orderEvents,
  orders,
  session,
  staffMembers,
  user,
} from "@/db/schema";
import {
  AddressIdInputSchema,
  AddressInputSchema,
  ProfileInputSchema,
  SignupInputSchema,
  type AddressInput,
  type CustomerProfileDTO,
  type ProfileInput,
  type SignupInput,
} from "@/lib/contracts/account";
import { ordersUserTag } from "@/lib/contracts/cache-tags";
import { fail, failValidation, ok, type ActionResult } from "@/lib/contracts/result";
import { getAuth } from "@/lib/server/auth/auth";
import { requireCustomer } from "@/lib/server/auth/dal";
import { guard } from "@/lib/server/auth/errors";
import { safeNextPath } from "@/lib/server/auth/next-path";
import { getDb } from "@/lib/server/db";
import { loadCustomerProfile } from "@/lib/server/account/queries";
import { limit, rateLimitMessage } from "@/lib/server/security/ratelimit";
import { getClientIp } from "@/lib/server/security/ip";

/**
 * Customer account Server Actions. Each one re-reads the session through the DAL
 * (never trusts the client), validates with the zod schemas of `lib/contracts/account.ts`, and
 * returns an `ActionResult` with French messages. Account data is read uncached at request time, so
 * a successful mutation calls `refresh()`; order caches tagged per user are `updateTag`ged
 * when account deletion changes them.
 */

const MSG = {
  phoneTaken: "Ce numéro est déjà associé à un compte.",
  emailTaken: "Cet email est déjà utilisé.",
  maxAddresses: "Vous avez atteint le maximum de 10 adresses enregistrées. Supprimez-en une pour en ajouter.",
} as const;
/** Same word as `DELETE_ACCOUNT_CONFIRMATION` in `lib/auth-client.ts` (a "use server" file cannot import a client module cleanly). */
const DELETE_ACCOUNT_CONFIRMATION = "SUPPRIMER";
const MAX_ADDRESSES = 10;

function isUniqueViolation(error: unknown, constraintHint: string): boolean {
  let e: unknown = error;
  for (let depth = 0; depth < 4 && e; depth++) {
    const err = e as { code?: string; constraint?: string; message?: string; cause?: unknown };
    if (err.code === "23505" && (!err.constraint || err.constraint.includes(constraintHint))) return true;
    if (typeof err.message === "string" && err.message.includes(constraintHint)) return true;
    e = err.cause;
  }
  return false;
}

// ---------------------------------------------------------------- sign-up

/**
 * Creates the customer, signs them in (session cookie) and returns where to go next.
 * Order: validation → rate limit (IP) → duplicate phone/email → Better Auth sign-up.
 */
export async function signUpCustomer(input: SignupInput): Promise<ActionResult<{ redirectTo: string }>> {
  return guard(async () => {
    const parsed = SignupInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const data = parsed.data;

    const h = await headers();
    const ip = getClientIp(h);

    const rl = await limit("signup", ip);
    if (!rl.ok) return fail("RATE_LIMITED", rateLimitMessage(rl.retryAfterSec));

    const db = getDb();
    const [phoneRow] = await db.select({ id: user.id }).from(user).where(eq(user.phone, data.phone)).limit(1);
    const [userWithEmail] = await db.select({ id: user.id }).from(user).where(eq(user.email, data.email)).limit(1);
    // An address on the team list cannot be claimed with a password: only its owner may attach it, through
    // Google (anyone could otherwise pre-register it and hold a password for the real owner's account).
    const [teamRow] = userWithEmail
      ? []
      : await db.select({ id: staffMembers.id }).from(staffMembers).where(eq(staffMembers.email, data.email)).limit(1);
    const emailRow = userWithEmail ?? teamRow;
    if (phoneRow || emailRow) {
      const fieldErrors: Record<string, string> = {};
      if (phoneRow) fieldErrors.phone = MSG.phoneTaken;
      if (emailRow) fieldErrors.email = MSG.emailTaken;
      return fail("CONFLICT", emailRow ? MSG.emailTaken : MSG.phoneTaken, fieldErrors);
    }

    try {
      await getAuth().api.signUpEmail({
        body: {
          name: `${data.firstName} ${data.lastName}`.trim(),
          email: data.email,
          password: data.password,
          firstName: data.firstName,
          lastName: data.lastName,
          phone: data.phone,
          consentAt: new Date(),
        },
        headers: h,
      });
    } catch (error) {
      // Lost a race with another sign-up using the same phone or email.
      if (isUniqueViolation(error, "user_phone_uq")) return fail("CONFLICT", MSG.phoneTaken, { phone: MSG.phoneTaken });
      const code = (error as { body?: { code?: string } } | null)?.body?.code;
      if (isUniqueViolation(error, "user_email_unique") || code === "USER_ALREADY_EXISTS" || code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
        return fail("CONFLICT", MSG.emailTaken, { email: MSG.emailTaken });
      }
      throw error;
    }

    return ok({ redirectTo: safeNextPath(data.next, "/compte") });
  });
}

// ---------------------------------------------------------------- profile

export async function updateProfile(input: ProfileInput): Promise<ActionResult<CustomerProfileDTO>> {
  return guard(async () => {
    const viewer = await requireCustomer();
    const parsed = ProfileInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const patch = parsed.data;
    const db = getDb();

    if (patch.phone !== undefined) {
      const [taken] = await db
        .select({ id: user.id })
        .from(user)
        .where(and(eq(user.phone, patch.phone), ne(user.id, viewer.userId)))
        .limit(1);
      if (taken) return fail("CONFLICT", MSG.phoneTaken, { phone: MSG.phoneTaken });
    }

    const firstName = patch.firstName ?? viewer.firstName;
    const lastName = patch.lastName ?? viewer.lastName;
    try {
      // Goes through Better Auth so the session cookie cache is refreshed with the new values.
      await getAuth().api.updateUser({
        body: {
          ...(patch.firstName !== undefined ? { firstName: patch.firstName } : {}),
          ...(patch.lastName !== undefined ? { lastName: patch.lastName } : {}),
          ...(patch.firstName !== undefined || patch.lastName !== undefined ? { name: `${firstName} ${lastName}`.trim() } : {}),
          ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
          ...(patch.changePreference !== undefined ? { changePreference: patch.changePreference } : {}),
        },
        headers: await headers(),
      });
    } catch (error) {
      if (isUniqueViolation(error, "user_phone_uq")) return fail("CONFLICT", MSG.phoneTaken, { phone: MSG.phoneTaken });
      throw error;
    }

    refresh();
    return ok(await loadCustomerProfile(viewer.userId));
  });
}

// ---------------------------------------------------------------- addresses

export async function saveAddress(input: AddressInput): Promise<ActionResult<{ id: string }>> {
  return guard(async () => {
    const viewer = await requireCustomer();
    const parsed = AddressInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const a = parsed.data;
    const db = getDb();

    const fields = {
      label: a.label,
      area: a.area,
      lat: a.lat,
      lng: a.lng,
      street: a.street,
      building: a.building,
      instructions: a.instructions,
      icon: a.icon,
    };

    const id = await db.transaction(async (tx) => {
      // Serialise this customer's address writes (default-address swap, address cap).
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`addr:${viewer.userId}`}))`);
      const [{ n }] = await tx.select({ n: count() }).from(customerAddresses).where(eq(customerAddresses.userId, viewer.userId));

      let addressId: string;
      let wasDefault = false;
      if (a.id) {
        const [existing] = await tx
          .select({ id: customerAddresses.id, isDefault: customerAddresses.isDefault })
          .from(customerAddresses)
          .where(and(eq(customerAddresses.id, a.id), eq(customerAddresses.userId, viewer.userId)))
          .limit(1);
        if (!existing) return null;
        await tx.update(customerAddresses).set(fields).where(eq(customerAddresses.id, existing.id));
        addressId = existing.id;
        wasDefault = existing.isDefault;
      } else {
        if (n >= MAX_ADDRESSES) return "max" as const;
        const [created] = await tx
          .insert(customerAddresses)
          .values({ ...fields, userId: viewer.userId, isDefault: false })
          .returning({ id: customerAddresses.id });
        addressId = created.id;
      }

      // The first address is the default; so is one flagged `makeDefault`.
      if (a.makeDefault || (!a.id && n === 0) || wasDefault) {
        if (!wasDefault) {
          await tx.update(customerAddresses).set({ isDefault: false }).where(and(eq(customerAddresses.userId, viewer.userId), eq(customerAddresses.isDefault, true)));
          await tx.update(customerAddresses).set({ isDefault: true }).where(eq(customerAddresses.id, addressId));
        }
      }
      return addressId;
    });

    if (id === null) return fail("NOT_FOUND", "Adresse introuvable.");
    if (id === "max") return fail("CONFLICT", MSG.maxAddresses);
    refresh();
    return ok({ id });
  });
}

export async function deleteAddress(id: string): Promise<ActionResult<null>> {
  return guard(async () => {
    const viewer = await requireCustomer();
    const parsed = AddressIdInputSchema.safeParse({ id });
    if (!parsed.success) return failValidation(parsed.error, "Adresse introuvable.");
    const db = getDb();

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`addr:${viewer.userId}`}))`);
      const [removed] = await tx
        .delete(customerAddresses)
        .where(and(eq(customerAddresses.id, parsed.data.id), eq(customerAddresses.userId, viewer.userId)))
        .returning({ wasDefault: customerAddresses.isDefault });
      if (!removed) return false;
      if (removed.wasDefault) {
        // Promote the most recent remaining address so the customer always has a default.
        const [next] = await tx
          .select({ id: customerAddresses.id })
          .from(customerAddresses)
          .where(eq(customerAddresses.userId, viewer.userId))
          .orderBy(sql`${customerAddresses.createdAt} desc`)
          .limit(1);
        if (next) await tx.update(customerAddresses).set({ isDefault: true }).where(eq(customerAddresses.id, next.id));
      }
      return true;
    });

    if (!result) return fail("NOT_FOUND", "Adresse introuvable.");
    refresh();
    return ok(null);
  });
}

export async function setDefaultAddress(id: string): Promise<ActionResult<null>> {
  return guard(async () => {
    const viewer = await requireCustomer();
    const parsed = AddressIdInputSchema.safeParse({ id });
    if (!parsed.success) return failValidation(parsed.error, "Adresse introuvable.");
    const db = getDb();

    const found = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`addr:${viewer.userId}`}))`);
      const [target] = await tx
        .select({ id: customerAddresses.id })
        .from(customerAddresses)
        .where(and(eq(customerAddresses.id, parsed.data.id), eq(customerAddresses.userId, viewer.userId)))
        .limit(1);
      if (!target) return false;
      await tx.update(customerAddresses).set({ isDefault: false }).where(and(eq(customerAddresses.userId, viewer.userId), eq(customerAddresses.isDefault, true)));
      await tx.update(customerAddresses).set({ isDefault: true }).where(eq(customerAddresses.id, target.id));
      return true;
    });

    if (!found) return fail("NOT_FOUND", "Adresse introuvable.");
    refresh();
    return ok(null);
  });
}

// ---------------------------------------------------------------- deletion

const ANONYMISED = {
  contactName: "Client supprimé",
  contactPhone: "000000000",
  street: "Adresse supprimée",
} as const;

/** Expires every Better Auth cookie of this browser (session, cache, any chunk), secure or not. */
async function clearAuthCookies() {
  const jar = await cookies();
  for (const { name } of jar.getAll()) {
    if (name.includes("better-auth")) jar.delete(name);
  }
}

/**
 * Deletes the signed-in customer's account after a typed confirmation (`SUPPRIMER`).
 * Orders are kept for accounting with their totals but lose every personal field; addresses,
 * staff notes and contact log, sessions and sign-in methods are deleted; the user row becomes an anonymous tombstone
 * (`deleted_at` set, unusable email, no phone) so its email and phone can be reused.
 * Staff members cannot delete their account here (their allowlist row is managed by an admin).
 */
export async function deleteMyAccount(confirmation: string): Promise<ActionResult<{ redirectTo: string }>> {
  return guard(async () => {
    const viewer = await requireCustomer();
    if (viewer.staff) {
      return fail("CONFLICT", "Un compte de l'équipe ne peut pas être supprimé ici. Demandez à un administrateur de le retirer de l'équipe.");
    }
    if (typeof confirmation !== "string" || confirmation.trim().toUpperCase() !== DELETE_ACCOUNT_CONFIRMATION) {
      return fail("VALIDATION", `Tapez ${DELETE_ACCOUNT_CONFIRMATION} pour confirmer la suppression.`, {
        confirmation: `Tapez ${DELETE_ACCOUNT_CONFIRMATION} pour confirmer.`,
      });
    }

    const uid = viewer.userId;
    const db = getDb();
    await db.transaction(async (tx) => {
      await tx
        .update(orders)
        .set({
          userId: null,
          guestTokenHash: null,
          contactName: ANONYMISED.contactName,
          contactPhone: ANONYMISED.contactPhone,
          email: null,
          addressLabel: null,
          street: ANONYMISED.street,
          building: "",
          instructions: "",
        })
        .where(eq(orders.userId, uid));
      await tx.update(orderEvents).set({ actorUserId: null }).where(eq(orderEvents.actorUserId, uid));
      await tx.delete(customerAddresses).where(eq(customerAddresses.userId, uid));
      // The staff-only note and contact log about this customer are personal data: gone with the account.
      await tx.delete(customerNotes).where(eq(customerNotes.userId, uid));
      await tx.delete(customerContacts).where(eq(customerContacts.userId, uid));
      await tx.delete(session).where(eq(session.userId, uid));
      await tx.delete(account).where(eq(account.userId, uid));
      await tx
        .update(user)
        .set({
          name: "Compte supprimé",
          email: `supprime-${uid}@deleted.invalid`,
          emailVerified: false,
          firstName: null,
          lastName: null,
          phone: null,
          image: null,
          deletedAt: new Date(),
        })
        .where(eq(user.id, uid));
    });

    // The database no longer has the session; drop this browser's cookies too.
    try {
      await getAuth().api.signOut({ headers: await headers() });
    } catch {
      /* the session row is already gone: cookies are cleared below */
    }
    await clearAuthCookies();

    updateTag(ordersUserTag(uid));
    refresh();
    return ok({ redirectTo: "/" });
  });
}
