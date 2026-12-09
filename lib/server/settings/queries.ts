import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/contracts/cache-tags";
import type { OrderingStatusDTO, StorefrontSettingsDTO } from "@/lib/contracts/settings";
import { computeOrderingStatus } from "./ordering-status";
import { buildStorefrontSettings } from "./read";

/**
 * Storefront settings reads. Tag: `settings` (restaurant info, hours, closures, pause, free-delivery
 * threshold). See `lib/server/catalogue/README.md` for the caching design.
 */

/**
 * Restaurant info, free-delivery threshold, weekly hours, upcoming closures, pause switch.
 * Cached for an hour (hours/closures only change by an admin edit, which invalidates the tag); `stale`
 * is 60 s so the pause switch reaches browsers within a minute.
 *
 * Do NOT derive "open now" from this in a cached scope: use `getOrderingStatus(now)`.
 */
export async function getStorefrontSettings(): Promise<StorefrontSettingsDTO> {
  "use cache";
  cacheTag(CACHE_TAGS.settings);
  cacheLife({ stale: 300, revalidate: 3600, expire: 86400 });
  return buildStorefrontSettings(Date.now());
}

/**
 * Open / closed / paused at `now` (epoch ms or Date) + next opening. NOT cached: it is request-time
 * data. Call it in a component under `<Suspense>`, after `await connection()`, so it stays out of the
 * static shell:
 *
 *   await connection();
 *   const status = await getOrderingStatus(Date.now());
 *
 * Only the settings it reads (hours, closures, pause) come from the cached read above, so a pause
 * toggle is visible on the next request after `updateTag("settings")`.
 */
export async function getOrderingStatus(now: number | Date): Promise<OrderingStatusDTO> {
  const nowMs = typeof now === "number" ? now : now.getTime();
  const s = await getStorefrontSettings();
  return computeOrderingStatus(s, nowMs);
}
