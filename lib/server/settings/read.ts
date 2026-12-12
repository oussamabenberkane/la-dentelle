import "server-only";
import { asc, eq, gte } from "drizzle-orm";
import { closures, openingHours, settings } from "@/db/schema";
import type { ClosureDTO, OpeningRangeDTO, RestaurantInfoDTO, StorefrontSettingsDTO } from "@/lib/contracts/settings";
import { algiersDateKey } from "@/lib/contracts/opening-hours";
import { getDb } from "../db";

/** Uncached settings builders (see `queries.ts` for the cached storefront read). */

const DAY_MS = 86_400_000;

type SettingsRow = typeof settings.$inferSelect;

/** The singleton settings row. A missing row means the seed was not run: fail loudly. */
export async function loadSettingsRow(): Promise<SettingsRow> {
  const [row] = await getDb().select().from(settings).where(eq(settings.id, 1)).limit(1);
  if (!row) throw new Error("settings row missing: run `pnpm db:seed`.");
  return row;
}

export function toRestaurantInfo(row: SettingsRow): RestaurantInfoDTO {
  return {
    name: row.restaurantName,
    phone: row.phone,
    conciergePhone: row.conciergePhone,
    whatsapp: row.whatsapp,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
  };
}

export async function loadHours(): Promise<OpeningRangeDTO[]> {
  const rows = await getDb()
    .select({ weekday: openingHours.weekday, opens: openingHours.opens, closes: openingHours.closes })
    .from(openingHours)
    .orderBy(asc(openingHours.weekday), asc(openingHours.opens));
  return rows;
}

/** Closures on or after `fromDate` (`YYYY-MM-DD`), soonest first; all of them when omitted. */
export async function loadClosures(fromDate?: string): Promise<ClosureDTO[]> {
  const rows = await getDb()
    .select({ id: closures.id, date: closures.date, reason: closures.reason })
    .from(closures)
    .where(fromDate ? gte(closures.date, fromDate) : undefined)
    .orderBy(asc(closures.date));
  return rows;
}

/**
 * What the storefront needs. Only closures from yesterday on are kept: an earlier one can no longer
 * change an answer (an overnight range starting yesterday is the oldest thing `isOpenAt` looks at).
 */
export async function buildStorefrontSettings(nowMs: number): Promise<StorefrontSettingsDTO> {
  const [row, hours, upcoming] = await Promise.all([
    loadSettingsRow(),
    loadHours(),
    loadClosures(algiersDateKey(nowMs - DAY_MS)),
  ]);
  return {
    restaurant: toRestaurantInfo(row),
    freeDeliveryThreshold: row.freeDeliveryThreshold,
    deliveryFee: row.deliveryFee,
    etaMin: row.deliveryEtaMin,
    etaMax: row.deliveryEtaMax,
    hours,
    closures: upcoming,
    paused: row.orderingPaused,
    pauseMessage: row.pauseMessage,
    orderingOverride: row.orderingOverride,
    orderingOverrideUntil: row.orderingOverrideUntil?.getTime() ?? null,
    weekendOrdering: row.weekendOrdering,
  };
}
