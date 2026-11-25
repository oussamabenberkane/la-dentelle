import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/contracts/cache-tags";
import type { ZoneDTO } from "@/lib/contracts/settings";
import { loadActiveZones } from "./read";

/**
 * Active delivery zones (id, name, aliases, fee, ETA window, map point), in display order.
 * Tag: `zones`. Cached for an hour with background refresh: only an admin edit changes zones, and it
 * invalidates the tag at once. `stale` 5 min: an already-open browser tab may show the previous fee
 * until its next navigation after that (the fee actually charged is always the one the server reads
 * at placement).
 */
export async function getZones(): Promise<ZoneDTO[]> {
  "use cache";
  cacheTag(CACHE_TAGS.zones);
  cacheLife({ stale: 300, revalidate: 3600, expire: 86400 });
  return loadActiveZones();
}
