import "server-only";
import type { QuoteDTO, QuoteInputSchema } from "@/lib/contracts/orders";
import { getDb } from "../db";
import { describePromo } from "../promos/describe";
import { validatePromo } from "../promos/validate";
import { loadActiveZone, loadPricingProducts } from "./data";
import { computeOrderingStatus, readOrderingContext, todayKeyOf } from "./ordering";
import { priceCart, type PromoEffect } from "./pricing";

type ParsedQuote = ReturnType<typeof QuoteInputSchema.parse>;

export const NO_DISCOUNT_MESSAGE = "Ce code n'apporte aucune réduction sur cette commande.";

/**
 * Server quote: fresh DB prices, zone fee, threshold, promo (customers only), opening state.
 * No writes. `promoBlockedMessage` short-circuits the promo check (rate limit reached).
 */
export async function buildQuote(
  input: ParsedQuote,
  userId: string | null,
  now: number,
  promoBlockedMessage?: string,
): Promise<QuoteDTO> {
  const db = getDb();
  const slugs = [...new Set(input.lines.map((l) => l.slug))];
  const [ctx, products, zone] = await Promise.all([
    readOrderingContext(db),
    loadPricingProducts(db, slugs),
    loadActiveZone(db, input.zoneId),
  ]);
  const ordering = computeOrderingStatus(ctx, now);
  const threshold = ctx?.freeDeliveryThreshold ?? 0;
  const base = {
    lines: input.lines,
    products,
    todayKey: todayKeyOf(now),
    zone: zone ? { fee: zone.fee } : null,
    freeDeliveryThreshold: threshold,
  };

  let priced = priceCart({ ...base, promo: null });
  let promoDto: QuoteDTO["promo"] = null;

  if (input.promoCode) {
    if (promoBlockedMessage) {
      promoDto = { code: input.promoCode, status: "invalid", message: promoBlockedMessage };
    } else {
      const check = await validatePromo(input.promoCode, userId, priced.subtotal, now, db);
      if (!check.ok) {
        promoDto = { code: input.promoCode, status: check.status === "account_required" ? "account_required" : "invalid", message: check.message };
      } else {
        const effect: PromoEffect = { kind: check.promo.kind, value: check.promo.value };
        const withPromo = priceCart({ ...base, promo: effect });
        if (withPromo.discount === 0 && !(effect.kind === "free_delivery" && zone === null)) {
          promoDto = { code: check.promo.code, status: "invalid", message: NO_DISCOUNT_MESSAGE };
        } else {
          priced = withPromo;
          promoDto = {
            code: check.promo.code,
            status: "applied",
            message:
              effect.kind === "free_delivery" && zone === null
                ? "La livraison sera offerte une fois votre adresse choisie."
                : describePromo({ ...effect, minSubtotal: 0 }),
          };
        }
      }
    }
  }

  const okLines = priced.lines.filter((l) => l.status === "ok").length;
  return {
    lines: priced.lines,
    subtotal: priced.subtotal,
    deliveryFee: priced.deliveryFee,
    zone: zone ? { id: zone.id, name: zone.name, etaMin: zone.etaMin, etaMax: zone.etaMax } : null,
    freeDeliveryThreshold: threshold,
    amountToFreeDelivery: priced.amountToFreeDelivery,
    discount: priced.discount,
    total: priced.total,
    promo: promoDto,
    ordering,
    canOrder: ordering.state === "open" && priced.unavailable.length === 0 && okLines > 0 && zone !== null,
  };
}
