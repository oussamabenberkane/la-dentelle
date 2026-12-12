import "server-only";
import { eq } from "drizzle-orm";
import { closures, openingHours, settings } from "@/db/schema";
import { algiersDateKey, algiersDayStart, bookableHours, getOpeningState } from "@/lib/contracts/opening-hours";
import type { OrderingStatusDTO } from "@/lib/contracts/settings";
import { formatDay, formatTime } from "@/lib/format";
import type { Db, Tx } from "../db";

/**
 * Fresh (never cached) read of everything needed to price and accept an order: the settings row
 * (delivery fee and free threshold, pause switch) plus opening hours and closures. Used by `quoteCart` and
 * inside the placement transaction, so the decision and the money come from the same snapshot.
 */

export interface OrderingContext {
  freeDeliveryThreshold: number;
  deliveryFee: number;
  eta: { min: number; max: number };
  paused: boolean;
  pauseMessage: string | null;
  orderingOverride: "open" | "closed" | null;
  orderingOverrideUntil: number | null;
  restaurant: { name: string; lat: number; lng: number };
  hours: { weekday: number; opens: string; closes: string }[];
  closures: { date: string }[];
}

export async function readOrderingContext(db: Db | Tx): Promise<OrderingContext | null> {
  const [row] = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);
  if (!row) return null;
  const [hours, closureRows] = await Promise.all([
    db.select({ weekday: openingHours.weekday, opens: openingHours.opens, closes: openingHours.closes }).from(openingHours),
    db.select({ date: closures.date }).from(closures),
  ]);
  return {
    freeDeliveryThreshold: row.freeDeliveryThreshold,
    deliveryFee: row.deliveryFee,
    eta: { min: row.deliveryEtaMin, max: row.deliveryEtaMax },
    paused: row.orderingPaused,
    pauseMessage: row.pauseMessage,
    orderingOverride: row.orderingOverride,
    orderingOverrideUntil: row.orderingOverrideUntil?.getTime() ?? null,
    restaurant: { name: row.restaurantName, lat: row.lat, lng: row.lng },
    hours: bookableHours(hours, row.weekendOrdering),
    closures: closureRows,
  };
}

const DAY = 86_400_000;

function reopeningMessage(nextOpeningAt: number | null, now: number): string {
  if (nextOpeningAt === null) return "Le restaurant est fermé pour le moment. Revenez bientôt.";
  const days = Math.round((algiersDayStart(nextOpeningAt) - algiersDayStart(now)) / DAY);
  if (days <= 0) return `Le restaurant est fermé. Réouverture à ${formatTime(nextOpeningAt)}.`;
  if (days === 1) return `Le restaurant est fermé. Réouverture demain à ${formatTime(nextOpeningAt)}.`;
  return `Le restaurant est fermé. Réouverture le ${formatDay(nextOpeningAt)} à ${formatTime(nextOpeningAt)}.`;
}

export function computeOrderingStatus(ctx: OrderingContext | null, now: number): OrderingStatusDTO {
  if (!ctx) {
    return { state: "closed", orderingOverride: null, message: "Les commandes sont momentanément indisponibles.", closesAt: null, nextOpeningAt: null };
  }
  const s = getOpeningState(ctx.hours, ctx.closures, ctx.paused, now);
  const orderingOverride = ctx.orderingOverrideUntil === null || ctx.orderingOverrideUntil > now ? ctx.orderingOverride : null;
  if (orderingOverride === "closed") {
    return { state: "closed", orderingOverride, message: "Le restaurant est fermé pour le moment.", closesAt: null, nextOpeningAt: ctx.orderingOverrideUntil };
  }
  if (ctx.paused) {
    return {
      state: "paused",
      orderingOverride,
      message: ctx.pauseMessage?.trim() || "Les commandes sont momentanément suspendues. Réessayez dans quelques instants.",
      closesAt: s.closesAt,
      nextOpeningAt: s.nextOpeningAt,
    };
  }
  if (orderingOverride === "open") return { state: "open", orderingOverride, message: null, closesAt: ctx.orderingOverrideUntil, nextOpeningAt: s.nextOpeningAt };
  if (s.open) return { state: "open", orderingOverride: null, message: null, closesAt: s.closesAt, nextOpeningAt: s.nextOpeningAt };
  return { state: "closed", orderingOverride: null, message: reopeningMessage(s.nextOpeningAt, now), closesAt: null, nextOpeningAt: s.nextOpeningAt };
}

/** Algiers calendar date (`YYYY-MM-DD`) of `now`. */
export const todayKeyOf = (now: number): string => algiersDateKey(now);
