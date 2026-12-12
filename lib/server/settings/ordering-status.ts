import "server-only";
/**
 * Ordering state (open / closed / paused) from the settings: PURE, no `server-only`, no clock read.
 * The caller passes `nowMs`, which is what keeps request-time data out of cached scopes:
 *
 *   // a component under <Suspense>
 *   await connection();
 *   const status = await getOrderingStatus(Date.now());
 *
 * ORDERS may import `computeOrderingStatus` / `isOrderingOpen` to apply the same rule to the settings
 * rows it reads fresh inside its transaction.
 */
import { algiersDateKey, bookableHours, getOpeningState, type ClosureDay, type OpeningRange } from "@/lib/contracts/opening-hours";
import type { OrderingStatusDTO } from "@/lib/contracts/settings";
import { formatDay, formatTime } from "@/lib/format";

const DAY_MS = 86_400_000;

export interface OrderingSettings {
  hours: readonly OpeningRange[];
  closures: readonly ClosureDay[];
  paused: boolean;
  pauseMessage: string | null;
  orderingOverride: "open" | "closed" | null;
  orderingOverrideUntil: number | null;
  weekendOrdering: boolean;
}

export const DEFAULT_PAUSE_MESSAGE = "Les commandes sont momentanément suspendues. Merci de votre patience.";

/** "à 18:30" / "demain à 11:30" / "le 14 octobre à 11:30" (Algiers time). */
function whenLabel(nextAt: number, nowMs: number): string {
  const nextKey = algiersDateKey(nextAt);
  if (nextKey === algiersDateKey(nowMs)) return `à ${formatTime(nextAt)}`;
  if (nextKey === algiersDateKey(nowMs + DAY_MS)) return `demain à ${formatTime(nextAt)}`;
  return `le ${formatDay(nextAt)} à ${formatTime(nextAt)}`;
}

export function computeOrderingStatus(settings: OrderingSettings, nowMs: number): OrderingStatusDTO {
  const hours = bookableHours(settings.hours, settings.weekendOrdering);
  const opening = getOpeningState(hours, settings.closures, settings.paused, nowMs);
  const orderingOverride = settings.orderingOverrideUntil === null || settings.orderingOverrideUntil > nowMs ? settings.orderingOverride : null;
  if (orderingOverride === "closed") {
    return { state: "closed", orderingOverride, message: "Nous sommes fermés pour le moment.", closesAt: null, nextOpeningAt: settings.orderingOverrideUntil };
  }
  if (settings.paused) {
    return {
      state: "paused",
      orderingOverride,
      message: settings.pauseMessage?.trim() || DEFAULT_PAUSE_MESSAGE,
      closesAt: opening.closesAt,
      nextOpeningAt: opening.nextOpeningAt,
    };
  }
  if (orderingOverride === "open") {
    return { state: "open", orderingOverride, message: null, closesAt: settings.orderingOverrideUntil, nextOpeningAt: opening.nextOpeningAt };
  }
  if (opening.open) {
    return { state: "open", orderingOverride: null, message: null, closesAt: opening.closesAt, nextOpeningAt: opening.nextOpeningAt };
  }
  const message =
    opening.nextOpeningAt === null
      ? "Nous sommes fermés pour le moment."
      : `Nous sommes fermés pour le moment. Réouverture ${whenLabel(opening.nextOpeningAt, nowMs)}.`;
  return { state: "closed", orderingOverride: null, message, closesAt: null, nextOpeningAt: opening.nextOpeningAt };
}

/** True when orders are accepted at `nowMs` (in hours, not closed that day, not paused). */
export function isOrderingOpen(settings: OrderingSettings, nowMs: number): boolean {
  return computeOrderingStatus(settings, nowMs).state === "open";
}
