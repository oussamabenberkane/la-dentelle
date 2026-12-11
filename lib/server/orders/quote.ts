import "server-only";
import type { QuoteDTO, QuoteInputSchema } from "@/lib/contracts/orders";
import { getDb } from "../db";
import { loadPricingProducts } from "./data";
import { computeOrderingStatus, readOrderingContext, todayKeyOf } from "./ordering";
import { priceCart } from "./pricing";

type ParsedQuote = ReturnType<typeof QuoteInputSchema.parse>;

/** Server quote: fresh DB prices, delivery fee, threshold, opening state. No writes. */
export async function buildQuote(input: ParsedQuote, now: number): Promise<QuoteDTO> {
  const db = getDb();
  const slugs = [...new Set(input.lines.map((l) => l.slug))];
  const [ctx, products] = await Promise.all([readOrderingContext(db), loadPricingProducts(db, slugs)]);
  const ordering = computeOrderingStatus(ctx, now);
  const threshold = ctx?.freeDeliveryThreshold ?? 0;
  const base = {
    lines: input.lines,
    products,
    todayKey: todayKeyOf(now),
    deliveryFee: ctx?.deliveryFee ?? 0,
    freeDeliveryThreshold: threshold,
  };

  const priced = priceCart(base);

  const okLines = priced.lines.filter((l) => l.status === "ok").length;
  return {
    lines: priced.lines,
    subtotal: priced.subtotal,
    deliveryFee: priced.deliveryFee,
    eta: ctx?.eta ?? { min: 30, max: 45 },
    freeDeliveryThreshold: threshold,
    amountToFreeDelivery: priced.amountToFreeDelivery,
    total: priced.total,
    ordering,
    canOrder: ordering.state === "open" && priced.unavailable.length === 0 && okLines > 0,
  };
}
