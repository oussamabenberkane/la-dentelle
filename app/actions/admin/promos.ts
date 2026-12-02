"use server";

import { updateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { promoCodes, settings } from "@/db/schema";
import { CACHE_TAGS } from "@/lib/contracts/cache-tags";
import {
  PromoInputSchema,
  SetPromoActiveInputSchema,
  SetPromoShowcaseInputSchema,
  WelcomePromoConfigInputSchema,
  type PromoInput,
  type SetPromoActiveInput,
  type SetPromoShowcaseInput,
  type WelcomePromoConfigDTO,
  type WelcomePromoConfigInput,
} from "@/lib/contracts/promos";
import { fail, failValidation, ok, type ActionResult } from "@/lib/contracts/result";
import { writeAudit } from "@/lib/server/audit";
import { requireStaff } from "@/lib/server/auth/dal";
import { guard } from "@/lib/server/auth/errors";
import { getDb } from "@/lib/server/db";

/**
 * Back-office promo actions (`promos:write`: owner, manager). The checkout reads codes uncached; the
 * home banner reads the showcased public codes from a cache tagged `promos:showcase`, which every
 * mutation here refreshes with `updateTag`. Every mutation is audited.
 * Personal codes (the welcome code issued at sign-up) cannot be edited here, only switched off.
 */

const isUniqueViolation = (error: unknown): boolean => {
  let e: unknown = error;
  for (let depth = 0; depth < 4 && e; depth++) {
    const err = e as { code?: string; cause?: unknown };
    if (err.code === "23505") return true;
    e = err.cause;
  }
  return false;
};

export async function upsertPromo(input: PromoInput): Promise<ActionResult<{ id: string }>> {
  return guard(async () => {
    const staff = await requireStaff("promos:write");
    const parsed = PromoInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const p = parsed.data;
    const bad = p.showcase ? showcaseDateError(p.showcase.startsAt ?? null, p.showcase.endsAt ?? null) : null;
    if (bad) return fail("VALIDATION", bad, { "showcase.endsAt": bad });
    const showcaseValues = p.showcase
      ? {
          showcaseActive: true,
          showcaseStartsAt: p.showcase.startsAt ? new Date(p.showcase.startsAt) : null,
          showcaseEndsAt: p.showcase.endsAt ? new Date(p.showcase.endsAt) : null,
          showcaseTitle: p.showcase.title || null,
          showcaseMessage: p.showcase.message || null,
        }
      : {};
    const values = {
      code: p.code,
      kind: p.kind,
      value: p.kind === "free_delivery" ? 0 : p.value,
      minSubtotal: p.minSubtotal,
      startsAt: p.startsAt === null ? null : new Date(p.startsAt),
      endsAt: p.endsAt === null ? null : new Date(p.endsAt),
      maxRedemptions: p.maxRedemptions,
      perCustomerLimit: p.perCustomerLimit,
      active: p.active,
      ...showcaseValues,
    };
    const db = getDb();
    try {
      if (p.id) {
        const [current] = await db.select({ ownerUserId: promoCodes.ownerUserId }).from(promoCodes).where(eq(promoCodes.id, p.id)).limit(1);
        if (!current) return fail("NOT_FOUND", "Ce code promo n'existe plus.");
        if (current.ownerUserId !== null) {
          return fail("CONFLICT", "Un code personnel ne se modifie pas : désactivez-le si besoin.");
        }
        await db.update(promoCodes).set(values).where(eq(promoCodes.id, p.id));
        await writeAudit({ actor: staff, action: "promo.update", entity: "promo", entityId: p.id, diff: values });
        updateTag(CACHE_TAGS.promosShowcase);
        return ok({ id: p.id });
      }
      const [row] = await db.insert(promoCodes).values(values).returning({ id: promoCodes.id });
      if (!row) return fail("INTERNAL", "Le code n'a pas pu être créé. Réessayez.");
      await writeAudit({ actor: staff, action: "promo.create", entity: "promo", entityId: row.id, diff: values });
      updateTag(CACHE_TAGS.promosShowcase);
      return ok({ id: row.id });
    } catch (error) {
      if (isUniqueViolation(error)) return fail("CONFLICT", "Ce code existe déjà.", { code: "Ce code existe déjà." });
      throw error;
    }
  });
}

export async function setPromoActive(input: SetPromoActiveInput): Promise<ActionResult<{ id: string; active: boolean }>> {
  return guard(async () => {
    const staff = await requireStaff("promos:write");
    const parsed = SetPromoActiveInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const { id, active } = parsed.data;
    const [row] = await getDb().update(promoCodes).set({ active }).where(eq(promoCodes.id, id)).returning({ id: promoCodes.id });
    if (!row) return fail("NOT_FOUND", "Ce code promo n'existe plus.");
    await writeAudit({ actor: staff, action: active ? "promo.enable" : "promo.disable", entity: "promo", entityId: id });
    updateTag(CACHE_TAGS.promosShowcase);
    return ok({ id, active });
  });
}

/** Error text when a showcase that is being switched on already ended (or ends before it starts). */
function showcaseDateError(startsAt: number | null, endsAt: number | null): string | null {
  if (endsAt !== null && endsAt <= Date.now()) return "La fin de la mise en avant est déjà passée : choisissez une date de fin à venir.";
  if (startsAt !== null && endsAt !== null && endsAt <= startsAt) return "La fin de la mise en avant doit être postérieure au début.";
  return null;
}

/**
 * Switches a code's storefront showcase on or off, and (re)schedules it ("Remettre en avant").
 * Dates left `undefined` keep their stored value, `null` clears them. Switching ON with a window that
 * already ended is refused: pick new dates. Works for personal codes too (shown to their owner only).
 */
export async function setPromoShowcase(input: SetPromoShowcaseInput): Promise<ActionResult<{ id: string; active: boolean }>> {
  return guard(async () => {
    const staff = await requireStaff("promos:write");
    const parsed = SetPromoShowcaseInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const p = parsed.data;
    const db = getDb();
    const [current] = await db
      .select({ startsAt: promoCodes.showcaseStartsAt, endsAt: promoCodes.showcaseEndsAt })
      .from(promoCodes)
      .where(eq(promoCodes.id, p.id))
      .limit(1);
    if (!current) return fail("NOT_FOUND", "Ce code promo n'existe plus.");
    const startsAt = p.startsAt === undefined ? (current.startsAt?.getTime() ?? null) : p.startsAt;
    const endsAt = p.endsAt === undefined ? (current.endsAt?.getTime() ?? null) : p.endsAt;
    if (p.active) {
      const bad = showcaseDateError(startsAt, endsAt);
      if (bad) return fail("VALIDATION", bad, { endsAt: bad });
    }
    const values = {
      showcaseActive: p.active,
      showcaseStartsAt: startsAt === null ? null : new Date(startsAt),
      showcaseEndsAt: endsAt === null ? null : new Date(endsAt),
      ...(p.title !== undefined ? { showcaseTitle: p.title || null } : {}),
      ...(p.message !== undefined ? { showcaseMessage: p.message || null } : {}),
    };
    await db.update(promoCodes).set(values).where(eq(promoCodes.id, p.id));
    await writeAudit({
      actor: staff,
      action: p.active ? (p.startsAt !== undefined || p.endsAt !== undefined ? "promo.showcase_rerun" : "promo.showcase_on") : "promo.showcase_off",
      entity: "promo",
      entityId: p.id,
      diff: values,
    });
    updateTag(CACHE_TAGS.promosShowcase);
    return ok({ id: p.id, active: p.active });
  });
}

/** Configures the personal code issued to each new customer (applies to FUTURE sign-ups only). */
export async function saveWelcomePromoConfig(input: WelcomePromoConfigInput): Promise<ActionResult<WelcomePromoConfigDTO>> {
  return guard(async () => {
    const staff = await requireStaff("promos:write");
    const parsed = WelcomePromoConfigInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const c = parsed.data;
    const config: WelcomePromoConfigDTO = {
      active: c.active,
      kind: c.kind,
      value: c.kind === "free_delivery" ? 0 : c.value,
      minSubtotal: c.minSubtotal,
      validDays: c.validDays,
    };
    const [row] = await getDb()
      .update(settings)
      .set({
        welcomePromoActive: config.active,
        welcomePromoKind: config.kind,
        welcomePromoValue: config.value,
        welcomePromoMinSubtotal: config.minSubtotal,
        welcomePromoValidDays: config.validDays,
      })
      .where(eq(settings.id, 1))
      .returning({ id: settings.id });
    if (!row) return fail("NOT_FOUND", "Les réglages du restaurant sont introuvables.");
    await writeAudit({ actor: staff, action: "promo.welcome_config", entity: "settings", entityId: "1", diff: { ...config } });
    return ok(config);
  });
}
