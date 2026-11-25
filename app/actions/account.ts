"use server";

import { and, count, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { refresh, updateTag } from "next/cache";
import {
  account,
  customerAddresses,
  deliveryZones,
  favorites,
  orderEvents,
  orders,
  products,
  promoCodes,
  promoRedemptions,
  session,
  user,
} from "@/db/schema";
import {
  AddressIdInputSchema,
  AddressInputSchema,
  MergeFavoritesInputSchema,
  ProfileInputSchema,
  SignupInputSchema,
  ToggleFavoriteInputSchema,
  type AddressInput,
  type CustomerProfileDTO,
  type ProfileInput,
  type SignupInput,
} from "@/lib/contracts/account";
import { ordersUserTag, promosUserTag } from "@/lib/contracts/cache-tags";
import { fail, failValidation, ok, type ActionResult } from "@/lib/contracts/result";
import { getAuth } from "@/lib/server/auth/auth";
import { requireCustomer } from "@/lib/server/auth/dal";
import { guard } from "@/lib/server/auth/errors";
import { safeNextPath } from "@/lib/server/auth/next-path";
import { getDb } from "@/lib/server/db";
import { loadCustomerProfile, loadFavoriteSlugs } from "@/lib/server/account/queries";
import { limit, rateLimitMessage } from "@/lib/server/security/ratelimit";
import { getClientIp } from "@/lib/server/security/ip";
import { verifyTurnstile } from "@/lib/server/security/turnstile";

/**
 * Customer account Server Actions (ORCHESTRATION §3.5). Each one re-reads the session through the DAL
 * (never trusts the client), validates with the zod schemas of `lib/contracts/account.ts`, and
 * returns an `ActionResult` with French messages. Account data is read uncached at request time, so
 * a successful mutation calls `refresh()`; order/promo caches tagged per user are `updateTag`ged
 * when account deletion changes them.
 */

const MSG = {
  phoneTaken: "Ce numéro est déjà associé à un compte.",
  emailTaken: "Cet email est déjà utilisé.",
  captcha: "La vérification anti-robot a échoué. Rechargez la page et réessayez.",
  maxAddresses: "Vous avez atteint le maximum de 10 adresses enregistrées. Supprimez-en une pour en ajouter.",
} as const;
/** Same word as `DELETE_ACCOUNT_CONFIRMATION` in `lib/auth-client.ts` (a "use server" file cannot import a client module cleanly). */
const DELETE_ACCOUNT_CONFIRMATION = "SUPPRIMER";
const MAX_ADDRESSES = 10;
const MAX_FAVORITES = 200;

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
 * Order: validation → rate limit (IP) → Turnstile → duplicate phone/email → Better Auth sign-up.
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
    if (!(await verifyTurnstile(data.turnstileToken, ip))) return fail("CAPTCHA_FAILED", MSG.captcha);

    const db = getDb();
    const [phoneRow] = await db.select({ id: user.id }).from(user).where(eq(user.phone, data.phone)).limit(1);
    const [emailRow] = await db.select({ id: user.id }).from(user).where(eq(user.email, data.email)).limit(1);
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

    const [zone] = await db
      .select({ id: deliveryZones.id })
      .from(deliveryZones)
      .where(and(eq(deliveryZones.id, a.zoneId), eq(deliveryZones.active, true)))
      .limit(1);
    if (!zone) return fail("VALIDATION", "Cette commune n'est pas desservie.", { zoneId: "Cette commune n'est pas desservie." });

    const fields = {
      label: a.label,
      communeId: a.zoneId,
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

// ---------------------------------------------------------------- favourites

export async function toggleFavorite(slug: string): Promise<ActionResult<{ favorite: boolean }>> {
  return guard<{ favorite: boolean }>(async () => {
    const viewer = await requireCustomer();
    const parsed = ToggleFavoriteInputSchema.safeParse({ slug });
    if (!parsed.success) return failValidation(parsed.error, "Plat introuvable.");
    const db = getDb();

    const [product] = await db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.slug, parsed.data.slug), isNull(products.archivedAt)))
      .limit(1);
    if (!product) return fail("NOT_FOUND", "Ce plat n'est plus au menu.");

    const removed = await db
      .delete(favorites)
      .where(and(eq(favorites.userId, viewer.userId), eq(favorites.productId, product.id)))
      .returning({ id: favorites.id });
    if (removed.length > 0) {
      refresh();
      return ok({ favorite: false });
    }

    const [{ n }] = await db.select({ n: count() }).from(favorites).where(eq(favorites.userId, viewer.userId));
    if (n >= MAX_FAVORITES) return fail("CONFLICT", "Vous avez atteint le maximum de favoris. Retirez-en un pour en ajouter.");
    await db.insert(favorites).values({ userId: viewer.userId, productId: product.id }).onConflictDoNothing();
    refresh();
    return ok({ favorite: true });
  });
}

/** Merges the guest's local favourites right after sign-in. Unknown, archived and hidden slugs are ignored. */
export async function mergeGuestFavorites(slugs: string[]): Promise<ActionResult<{ favorites: string[] }>> {
  return guard(async () => {
    const viewer = await requireCustomer();
    const parsed = MergeFavoritesInputSchema.safeParse(slugs);
    if (!parsed.success) return failValidation(parsed.error);
    const unique = [...new Set(parsed.data)];
    const db = getDb();

    if (unique.length > 0) {
      const found = await db
        .select({ id: products.id })
        .from(products)
        .where(and(inArray(products.slug, unique), isNull(products.archivedAt), ne(products.availability, "hidden")));
      const [{ n }] = await db.select({ n: count() }).from(favorites).where(eq(favorites.userId, viewer.userId));
      const room = Math.max(0, MAX_FAVORITES - n);
      const toAdd = found.slice(0, room).map((p) => ({ userId: viewer.userId, productId: p.id }));
      if (toAdd.length > 0) await db.insert(favorites).values(toAdd).onConflictDoNothing();
    }

    refresh();
    return ok({ favorites: await loadFavoriteSlugs(viewer.userId) });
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
 * favourites, sessions and sign-in methods are deleted; the user row becomes an anonymous tombstone
 * (`deleted_at` set, unusable email, no phone) so its email and phone can be reused.
 * Staff members cannot delete their account here (their allowlist row is managed by the owner).
 */
export async function deleteMyAccount(confirmation: string): Promise<ActionResult<{ redirectTo: string }>> {
  return guard(async () => {
    const viewer = await requireCustomer();
    if (viewer.staff) {
      return fail("CONFLICT", "Un compte de l'équipe ne peut pas être supprimé ici. Demandez au propriétaire de le retirer de l'équipe.");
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
      await tx.update(promoRedemptions).set({ userId: null }).where(eq(promoRedemptions.userId, uid));
      // Personal codes (welcome) die with the account; the redemptions above keep the accounting trail.
      await tx.update(promoCodes).set({ active: false }).where(eq(promoCodes.ownerUserId, uid));
      await tx.delete(customerAddresses).where(eq(customerAddresses.userId, uid));
      await tx.delete(favorites).where(eq(favorites.userId, uid));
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
    updateTag(promosUserTag(uid));
    refresh();
    return ok({ redirectTo: "/" });
  });
}
