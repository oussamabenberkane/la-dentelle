"use server";

import { eq } from "drizzle-orm";
import { promoCodes, settings } from "@/db/schema";
import {
  PromoInputSchema,
  SetPromoActiveInputSchema,
  WelcomePromoConfigInputSchema,
  type PromoInput,
  type SetPromoActiveInput,
  type WelcomePromoConfigDTO,
  type WelcomePromoConfigInput,
} from "@/lib/contracts/promos";
import { fail, failValidation, ok, type ActionResult } from "@/lib/contracts/result";
import { writeAudit } from "@/lib/server/audit";
import { requireStaff } from "@/lib/server/auth/dal";
import { guard } from "@/lib/server/auth/errors";
import { getDb } from "@/lib/server/db";

/**
 * Back-office promo actions (`promos:write`: owner, manager). Codes live only in the database and are
 * read uncached by the checkout, so there is no cache tag to invalidate; every mutation is audited.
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
        return ok({ id: p.id });
      }
      const [row] = await db.insert(promoCodes).values(values).returning({ id: promoCodes.id });
      if (!row) return fail("INTERNAL", "Le code n'a pas pu être créé. Réessayez.");
      await writeAudit({ actor: staff, action: "promo.create", entity: "promo", entityId: row.id, diff: values });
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
    return ok({ id, active });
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
