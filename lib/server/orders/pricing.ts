import "server-only";
import { MAX_QUANTITY } from "@/lib/contracts/primitives";
import type { ProductAvailability, PromoKind } from "@/lib/contracts/enums";
import type { QuoteLineDTO, QuoteLineStatus } from "@/lib/contracts/orders";

/**
 * Pricing core: a PURE function (no I/O, no clock). The caller reads products, zone, threshold and
 * promo fresh from the database and passes them in; nothing here trusts a client price.
 * Whole dinars only. Matches the old `computeTotals` for the seed data (600 DA below 3 000 DA,
 * free from the threshold).
 */

export interface PricingProduct {
  slug: string;
  name: string;
  price: number;
  image: string | null;
  availability: ProductAvailability;
  /** Algiers date `YYYY-MM-DD` the product was marked sold out. */
  soldOutOn: string | null;
  archived: boolean;
}

/** Same rule as the schema comment: `sold_out_today` only counts on the day it was set. */
export function lineStatusOf(p: PricingProduct | undefined, todayKey: string): QuoteLineStatus {
  if (!p || p.archived) return "removed";
  if (p.availability === "hidden") return "hidden";
  if (p.availability === "sold_out_today" && p.soldOutOn === todayKey) return "sold_out_today";
  return "ok";
}

export interface PromoEffect {
  kind: PromoKind;
  value: number;
}

export interface PricingInput {
  lines: { slug: string; quantity: number; note?: string | undefined }[];
  products: ReadonlyMap<string, PricingProduct>;
  /** Algiers date key of "now" (for the sold-out rule). */
  todayKey: string;
  /** Null until a zone is chosen. */
  zone: { fee: number } | null;
  freeDeliveryThreshold: number;
  /** An already validated promo (or null). */
  promo: PromoEffect | null;
}

export interface UnavailableLine {
  slug: string;
  name: string;
  status: Exclude<QuoteLineStatus, "ok">;
}

export interface PricingResult {
  lines: QuoteLineDTO[];
  /** Sum of the `ok` lines only. */
  subtotal: number;
  /** Null while the zone is unknown. */
  deliveryFee: number | null;
  /** True when the subtotal reached the threshold. */
  thresholdReached: boolean;
  amountToFreeDelivery: number;
  /** Percent/fixed: off the subtotal (capped). free_delivery: the zone fee waived. */
  discount: number;
  /** subtotal + (deliveryFee ?? 0) - discount. */
  total: number;
  unavailable: UnavailableLine[];
  warnings: string[];
}

export function priceCart(input: PricingInput): PricingResult {
  const warnings: string[] = [];

  // Merge duplicate slugs (a client bug or a tampered cart), clamp to the max quantity.
  const merged = new Map<string, { quantity: number; note?: string }>();
  for (const l of input.lines) {
    const prev = merged.get(l.slug);
    const quantity = (prev?.quantity ?? 0) + l.quantity;
    const note = prev?.note ?? (l.note ? l.note : undefined);
    merged.set(l.slug, note ? { quantity, note } : { quantity });
  }

  const lines: QuoteLineDTO[] = [];
  const unavailable: UnavailableLine[] = [];
  let subtotal = 0;

  for (const [slug, m] of merged) {
    const product = input.products.get(slug);
    const status = lineStatusOf(product, input.todayKey);
    let quantity = m.quantity;
    if (quantity > MAX_QUANTITY) {
      quantity = MAX_QUANTITY;
      warnings.push(`Quantité limitée à ${MAX_QUANTITY} pour « ${product?.name ?? slug} ».`);
    }
    if (status !== "ok" || !product) {
      const name = product?.name ?? slug;
      lines.push({
        slug,
        name,
        unitPrice: product?.price ?? 0,
        quantity,
        lineTotal: 0,
        image: product?.image ?? null,
        status: status === "ok" ? "removed" : status,
        ...(m.note ? { note: m.note } : {}),
      });
      unavailable.push({ slug, name, status: status === "ok" ? "removed" : status });
      continue;
    }
    const lineTotal = product.price * quantity;
    subtotal += lineTotal;
    lines.push({
      slug,
      name: product.name,
      unitPrice: product.price,
      quantity,
      lineTotal,
      image: product.image,
      status: "ok",
      ...(m.note ? { note: m.note } : {}),
    });
  }

  const thresholdReached = subtotal === 0 || subtotal >= input.freeDeliveryThreshold;
  const deliveryFee = input.zone === null ? null : thresholdReached ? 0 : input.zone.fee;
  const amountToFreeDelivery = Math.max(0, input.freeDeliveryThreshold - subtotal);

  let discount = 0;
  if (input.promo && subtotal > 0) {
    if (input.promo.kind === "percent") {
      discount = Math.min(subtotal, Math.floor((subtotal * input.promo.value) / 100));
    } else if (input.promo.kind === "fixed") {
      discount = Math.min(subtotal, input.promo.value);
    } else {
      // free_delivery: waive the fee (the order keeps the zone fee, the discount cancels it).
      const fee = input.zone && !thresholdReached ? input.zone.fee : 0;
      discount = fee;
    }
  }
  // free_delivery stores the real fee on the order and the same amount as discount, so `deliveryFee` stays
  // what the zone charges; only the threshold zeroes the fee itself.
  const total = subtotal + (deliveryFee ?? 0) - discount;

  return { lines, subtotal, deliveryFee, thresholdReached, amountToFreeDelivery, discount, total, unavailable, warnings };
}
