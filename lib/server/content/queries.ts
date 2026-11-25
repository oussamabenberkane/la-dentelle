import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/contracts/cache-tags";
import type { HomeContentDTO } from "@/lib/contracts/content";
import { buildHomeContent } from "./read";

/**
 * Home content: active hero slides, the promo ribbon (null when off), active sections with the slugs
 * of their picked products, in display order.
 *
 * Tags: `content:home` (slides, ribbon, sections, picks) AND `catalogue`: a pick that becomes hidden or
 * archived is filtered out here, so a product edit must also refresh this read. The slugs are looked up
 * in `getCatalogue()` by the page (a sold-out pick stays listed; the card shows "Épuisé").
 *
 * Cached for an hour with background refresh; edits invalidate immediately. `stale` 5 min.
 */
export async function getHomeContent(): Promise<HomeContentDTO> {
  "use cache";
  cacheTag(CACHE_TAGS.contentHome, CACHE_TAGS.catalogue);
  cacheLife({ stale: 300, revalidate: 3600, expire: 86400 });
  return buildHomeContent("storefront");
}
