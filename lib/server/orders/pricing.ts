import "server-only";
import { MAX_QUANTITY } from "@/lib/contracts/primitives";
import type { ProductAvailability } from "@/lib/contracts/enums";
import type { QuoteLineDTO, QuoteLineStatus } from "@/lib/contracts/orders";

/**
 * Pricing core: a PURE function (no I/O, no clock). The caller reads products, delivery fee and threshold
 * fresh from the database and passes them in; nothing here trusts a client price.
 * Whole dinars only.
 */

export interface PricingProduct {
  slug: string;
  name: string;
  price: number;
  sizes: { id: string; label: string; price: number }[];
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

export interface PricingInput {
  lines: { slug: string; size?: string | undefined; quantity: number; note?: string | undefined }[];
  products: ReadonlyMap<string, PricingProduct>;
  /** Algiers date key of "now" (for the sold-out rule). */
  todayKey: string;
  /** Flat fee charged below the free threshold. */
  deliveryFee: number;
  freeDeliveryThreshold: number;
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
  deliveryFee: number;
  /** True when the subtotal reached the threshold. */
  thresholdReached: boolean;
  amountToFreeDelivery: number;
  /** subtotal + deliveryFee. */
  total: number;
  unavailable: UnavailableLine[];
  warnings: string[];
}

export function priceCart(input: PricingInput): PricingResult {
  const warnings: string[] = [];

  // Merge duplicate dish + size pairs (a client bug or a tampered cart), clamp to the max quantity.
  const merged = new Map<string, { slug: string; size?: string; quantity: number; note?: string }>();
  for (const l of input.lines) {
    const key = `${l.slug}|${l.size ?? ""}`;
    const prev = merged.get(key);
    const quantity = (prev?.quantity ?? 0) + l.quantity;
    const note = prev?.note ?? (l.note ? l.note : undefined);
    merged.set(key, { slug: l.slug, ...(l.size ? { size: l.size } : {}), quantity, ...(note ? { note } : {}) });
  }

  const lines: QuoteLineDTO[] = [];
  const unavailable: UnavailableLine[] = [];
  let subtotal = 0;

  for (const m of merged.values()) {
    const { slug } = m;
    const product = input.products.get(slug);
    const size = product?.sizes.find((s) => s.id === m.size);
    let status = lineStatusOf(product, input.todayKey);
    // A sized dish needs one of its sizes; a single-price dish takes none.
    if (status === "ok" && product && (product.sizes.length > 0 ? !size : m.size !== undefined)) status = "removed";
    const name = product ? (size ? `${product.name} (${size.label})` : product.name) : slug;
    const unitPrice = size?.price ?? product?.price ?? 0;
    let quantity = m.quantity;
    if (quantity > MAX_QUANTITY) {
      quantity = MAX_QUANTITY;
      warnings.push(`Quantité limitée à ${MAX_QUANTITY} pour « ${name} ».`);
    }
    const lineTotal = status === "ok" ? unitPrice * quantity : 0;
    subtotal += lineTotal;
    lines.push({
      slug,
      ...(m.size ? { size: m.size } : {}),
      name,
      unitPrice,
      quantity,
      lineTotal,
      image: product?.image ?? null,
      status,
      ...(m.note ? { note: m.note } : {}),
    });
    if (status !== "ok") unavailable.push({ slug, name, status });
  }

  // A threshold of 0 means free delivery is not offered.
  const thresholdReached = subtotal === 0 || (input.freeDeliveryThreshold > 0 && subtotal >= input.freeDeliveryThreshold);
  const deliveryFee = thresholdReached ? 0 : input.deliveryFee;
  const amountToFreeDelivery = Math.max(0, input.freeDeliveryThreshold - subtotal);

  const total = subtotal + deliveryFee;

  return { lines, subtotal, deliveryFee, thresholdReached, amountToFreeDelivery, total, unavailable, warnings };
}
