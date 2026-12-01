import "server-only";
import type { PromoKind } from "@/lib/contracts/enums";
import type { PromoStatus, ShowcaseState } from "@/lib/contracts/promos";
import { formatPrice } from "@/lib/format";

/** The discount alone, e.g. "20 % de réduction": the default showcase headline. */
export function promoHeadline(p: { kind: PromoKind; value: number }): string {
  return p.kind === "percent" ? `${p.value} % de réduction` : p.kind === "fixed" ? `${formatPrice(p.value)} offerts` : "Livraison offerte";
}

/** Short French description of a code, e.g. "500 DA offerts dès 2 000 DA d'achat". */
export function describePromo(p: { kind: PromoKind; value: number; minSubtotal: number }): string {
  const base = promoHeadline(p);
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

export interface ShowcaseWindow {
  showcaseActive: boolean;
  showcaseStartsAt: Date | null;
  showcaseEndsAt: Date | null;
}

/** True while the showcase switch is on and `now` is inside its window (null = open on that side). */
export function showcaseWindowOpen(p: ShowcaseWindow, now: number): boolean {
  if (!p.showcaseActive) return false;
  if (p.showcaseStartsAt && p.showcaseStartsAt.getTime() > now) return false;
  if (p.showcaseEndsAt && p.showcaseEndsAt.getTime() <= now) return false;
  return true;
}

/** Back-office state of a code's showcase; the code's own status can end or hide it. */
export function showcaseStateOf(p: ShowcaseWindow, codeStatus: PromoStatus, now: number): ShowcaseState {
  if (!p.showcaseActive) return "off";
  if (p.showcaseEndsAt && p.showcaseEndsAt.getTime() <= now) return "ended";
  if (codeStatus === "disabled") return "off";
  if (codeStatus === "expired" || codeStatus === "used_up") return "ended";
  if ((p.showcaseStartsAt && p.showcaseStartsAt.getTime() > now) || codeStatus === "scheduled") return "scheduled";
  return "live";
}

/** Customer-facing text of a showcase: the admin's headline, or the discount itself. */
export function showcaseTextOf(p: { kind: PromoKind; value: number; showcaseTitle: string | null; showcaseMessage: string | null }) {
  return { title: p.showcaseTitle?.trim() || promoHeadline(p), message: p.showcaseMessage?.trim() || null };
}
