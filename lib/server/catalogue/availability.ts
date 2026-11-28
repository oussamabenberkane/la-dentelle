import "server-only";
/**
 * Product availability rules, shared by CATALOGUE (storefront DTOs, admin) and ORDERS (placement).
 *
 * PURE and dependency-free on purpose (no `server-only`, no DB): ORDERS imports it read-only inside
 * its transaction, so both agents compute "available now" with the very same code. See README §
 * "Availability".
 *
 *   stored `availability`   `sold_out_on`      effective now
 *   available               (ignored)          available
 *   hidden                  (ignored)          hidden        (not on the menu, not purchasable)
 *   sold_out_today          == today (Algiers) sold_out_today
 *   sold_out_today          in the future      sold_out_today (clock/typo: fail closed)
 *   sold_out_today          < today            available     (auto-reset, no job needed)
 *   sold_out_today          null               sold_out_today (inconsistent row: fail closed)
 *
 * "Today" is the Algiers calendar day (UTC+1, no DST) as `YYYY-MM-DD`; ISO dates compare correctly
 * as strings.
 */
import type { ProductAvailability } from "@/lib/contracts/enums";
import { algiersDateKey, algiersDayStart } from "@/lib/contracts/opening-hours";

const DAY_MS = 86_400_000;

/** What the rules need from a product row (a DB row, a DTO + `soldOutOn`, or a snapshot). */
export interface AvailabilityFields {
  /** Stored value (`products.availability`), NOT the resolved one. */
  availability: ProductAvailability;
  /** `products.sold_out_on` (`YYYY-MM-DD`, Algiers) or null. */
  soldOutOn: string | null;
  /** `products.archived_at`: a Date, epoch ms, or null/undefined when active. */
  archivedAt?: Date | number | null;
}

/** An Algiers day: a `YYYY-MM-DD` key, or an instant (epoch ms / Date) converted to its Algiers day. */
export type AlgiersDay = string | number | Date;

export function toAlgiersDateKey(day: AlgiersDay): string {
  if (typeof day === "string") return day;
  return algiersDateKey(typeof day === "number" ? day : day.getTime());
}

/** Today's Algiers date key. Pass an instant to inject a date (verification, tests). */
export function algiersToday(now: number | Date = Date.now()): string {
  return toAlgiersDateKey(typeof now === "number" ? now : now.getTime());
}

/** Seconds from `nowMs` to the next Algiers midnight (≥ 1). Drives the cache lifetime of availability reads. */
export function secondsToAlgiersMidnight(nowMs: number): number {
  return Math.max(1, Math.ceil((algiersDayStart(nowMs) + DAY_MS - nowMs) / 1000));
}

/** Resolves the stored availability for the given Algiers day (see the table above). */
export function effectiveAvailability(
  stored: ProductAvailability,
  soldOutOn: string | null,
  today: AlgiersDay,
): ProductAvailability {
  if (stored !== "sold_out_today") return stored;
  const todayKey = toAlgiersDateKey(today);
  return soldOutOn === null || soldOutOn >= todayKey ? "sold_out_today" : "available";
}

/**
 * Can a customer order this product right now? True only for an active (not archived) product whose
 * effective availability is `available`. `nowAlgiersDate` is the Algiers day: a `YYYY-MM-DD` key, or
 * an instant that is converted (so `isPurchasable(p, Date.now())` works too).
 */
export function isPurchasable(product: AvailabilityFields, nowAlgiersDate: AlgiersDay): boolean {
  if (product.archivedAt !== null && product.archivedAt !== undefined) return false;
  return effectiveAvailability(product.availability, product.soldOutOn, nowAlgiersDate) === "available";
}
