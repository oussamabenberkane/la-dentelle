import "server-only";
import type { PromoKind } from "@/lib/contracts/enums";
import type { PromoStatus } from "@/lib/contracts/promos";
import { formatPrice } from "@/lib/format";

/** Short French description of a code, e.g. "500 DA offerts dès 2 000 DA d'achat". */
export function describePromo(p: { kind: PromoKind; value: number; minSubtotal: number }): string {
  const base =
    p.kind === "percent" ? `${p.value} % de réduction` : p.kind === "fixed" ? `${formatPrice(p.value)} offerts` : "Livraison offerte";
  return p.minSubtotal > 0 ? `${base} dès ${formatPrice(p.minSubtotal)} d'achat` : base;
}

export interface PromoStatusInput {
  active: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
  maxRedemptions: number | null;
  redemptionCount: number;
}

/** Back-office status of a code. */
export function promoStatusOf(p: PromoStatusInput, now: number): PromoStatus {
  if (!p.active) return "disabled";
  if (p.endsAt && p.endsAt.getTime() <= now) return "expired";
  if (p.maxRedemptions !== null && p.redemptionCount >= p.maxRedemptions) return "used_up";
  if (p.startsAt && p.startsAt.getTime() > now) return "scheduled";
  return "active";
}
