import "server-only";
import { and, count, eq } from "drizzle-orm";
import { promoCodes, promoRedemptions } from "@/db/schema";
import type { PromoKind } from "@/lib/contracts/enums";
import { formatDay, formatPrice } from "@/lib/format";
import { getDb, type Db, type Tx } from "../db";

/**
 * Promo validation. Codes are an ACCOUNT-ONLY perk: a guest always gets `account_required`.
 * Messages are French and deliberately generic where precision would leak information (an unknown
 * code and somebody else's personal code both read "n'est pas valide").
 */

export type ValidPromo = { id: string; code: string; kind: PromoKind; value: number };

export type PromoCheck =
  | { ok: true; promo: ValidPromo }
  | { ok: false; status: "invalid" | "account_required"; message: string };

export const PROMO_MESSAGES = {
  accountRequired: "Les codes promo sont réservés aux clients connectés. Connectez-vous ou créez un compte pour l'utiliser.",
  invalid: "Ce code promo n'est pas valide.",
  inactive: "Ce code promo n'est plus valable.",
  used: "Vous avez déjà utilisé ce code promo.",
  usedUp: "Ce code promo a atteint sa limite d'utilisation.",
} as const;

export interface ValidateOptions {
  /** Lock the promo row (`for update`) so concurrent placements cannot exceed the limits. */
  lock?: boolean;
}

export async function validatePromo(
  code: string,
  userId: string | null,
  subtotal: number,
  now: number,
  db: Db | Tx = getDb(),
  options: ValidateOptions = {},
): Promise<PromoCheck> {
  if (!userId) return { ok: false, status: "account_required", message: PROMO_MESSAGES.accountRequired };

  const query = db.select().from(promoCodes).where(eq(promoCodes.code, code.trim().toUpperCase())).limit(1);
  const [promo] = await (options.lock ? query.for("update") : query);
  if (!promo || (promo.ownerUserId !== null && promo.ownerUserId !== userId)) {
    return { ok: false, status: "invalid", message: PROMO_MESSAGES.invalid };
  }
  if (!promo.active || (promo.endsAt && promo.endsAt.getTime() <= now)) {
    return { ok: false, status: "invalid", message: PROMO_MESSAGES.inactive };
  }
  if (promo.startsAt && promo.startsAt.getTime() > now) {
    return { ok: false, status: "invalid", message: `Ce code sera valable à partir du ${formatDay(promo.startsAt.getTime())}.` };
  }
  if (subtotal < promo.minSubtotal) {
    return {
      ok: false,
      status: "invalid",
      message: `Ce code est valable dès ${formatPrice(promo.minSubtotal)} d'achat (il vous manque ${formatPrice(promo.minSubtotal - subtotal)}).`,
    };
  }
  if (promo.maxRedemptions !== null) {
    const [row] = await db.select({ n: count() }).from(promoRedemptions).where(eq(promoRedemptions.promoCodeId, promo.id));
    if ((row?.n ?? 0) >= promo.maxRedemptions) return { ok: false, status: "invalid", message: PROMO_MESSAGES.usedUp };
  }
  if (promo.perCustomerLimit !== null) {
    const [row] = await db
      .select({ n: count() })
      .from(promoRedemptions)
      .where(and(eq(promoRedemptions.promoCodeId, promo.id), eq(promoRedemptions.userId, userId)));
    if ((row?.n ?? 0) >= promo.perCustomerLimit) return { ok: false, status: "invalid", message: PROMO_MESSAGES.used };
  }
  return { ok: true, promo: { id: promo.id, code: promo.code, kind: promo.kind, value: promo.value } };
}
