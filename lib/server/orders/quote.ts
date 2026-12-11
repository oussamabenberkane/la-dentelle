import "server-only";
import type { QuoteDTO, QuoteInputSchema } from "@/lib/contracts/orders";
import { getDb } from "../db";
import { loadActiveZone, loadPricingProducts } from "./data";
import { computeOrderingStatus, readOrderingContext, todayKeyOf } from "./ordering";
import { priceCart } from "./pricing";

type ParsedQuote = ReturnType<typeof QuoteInputSchema.parse>;

/** Server quote: fresh DB prices, zone fee, threshold, opening state. No writes. */
export async function buildQuote(input: ParsedQuote, now: number): Promise<QuoteDTO> {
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

  const priced = priceCart(base);

  const okLines = priced.lines.filter((l) => l.status === "ok").length;
  return {
    lines: priced.lines,
    subtotal: priced.subtotal,
    deliveryFee: priced.deliveryFee,
    zone: zone ? { id: zone.id, name: zone.name, etaMin: zone.etaMin, etaMax: zone.etaMax } : null,
    freeDeliveryThreshold: threshold,
    amountToFreeDelivery: priced.amountToFreeDelivery,
    total: priced.total,
    ordering,
    canOrder: ordering.state === "open" && priced.unavailable.length === 0 && okLines > 0 && zone !== null,
  };
}
