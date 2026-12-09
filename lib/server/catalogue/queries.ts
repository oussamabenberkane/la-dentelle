import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CACHE_TAGS, productTag } from "@/lib/contracts/cache-tags";
import type { CatalogueDTO, ProductDTO } from "@/lib/contracts/catalogue";
import { secondsToAlgiersMidnight } from "./availability";
import { buildCatalogue, buildProduct, buildProductSlugs } from "./read";

/**
 * Storefront catalogue reads: `'use cache'` + tags, shared by every visitor. Caching design and the
 * reasons behind each lifetime: see README.md.
 *
 * Lifetime of the availability-bearing reads: `revalidate` = min(15 min, time left until the next
 * Algiers midnight), so a product marked "épuisé aujourd'hui" reads available again right after
 * midnight with no job and no manual invalidation. The 15-minute ceiling also refreshes the
 * 30-day popularity (it is not tagged: orders do not invalidate the catalogue). `stale` is 5 min (below that, Next excludes the read from the App Shell and the page blocks); a
 * browser may show an availability up to 5 min old (placement re-checks on the server).
 * Edits invalidate immediately through the tags (`updateTag` in the admin actions).
 *
 * Never call these with request data: nothing here reads cookies/headers.
 */

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Products (visible only, effective availability + popularity), categories in use, labels. Tag: `catalogue`. */
export async function getCatalogue(): Promise<CatalogueDTO> {
  "use cache";
  cacheTag(CACHE_TAGS.catalogue);
  const nowMs = Date.now();
  const revalidate = Math.min(900, secondsToAlgiersMidnight(nowMs));
  cacheLife({ stale: 300, revalidate, expire: Math.max(3600, revalidate + 300) });
  return buildCatalogue(nowMs);
}

/** Cached core of `getProductBySlug`; only ever called with a well-formed slug. Tag: `product:<slug>`. */
async function readProduct(slug: string): Promise<ProductDTO | null> {
  "use cache";
  cacheTag(productTag(slug));
  const nowMs = Date.now();
  const product = await buildProduct(slug, nowMs);
  if (product) {
    const revalidate = Math.min(900, secondsToAlgiersMidnight(nowMs));
    cacheLife({ stale: 300, revalidate, expire: Math.max(3600, revalidate + 300) });
  } else {
    // Unknown / hidden / archived: keep it short so a product created later shows up quickly even
    // without the (already issued) `product:<slug>` invalidation.
    cacheLife({ stale: 30, revalidate: 60, expire: 600 });
  }
  return product;
}

/**
 * One visible product by slug, or `null` (unknown, hidden or archived: render `notFound()`).
 * A malformed slug short-circuits to `null` before the cache, so garbage URLs cannot create cache
 * entries. Tag: `product:<slug>`.
 */
export async function getProductBySlug(slug: string): Promise<ProductDTO | null> {
  if (typeof slug !== "string" || slug.length === 0 || slug.length > 80 || !SLUG.test(slug)) return null;
  return readProduct(slug);
}

/** Slugs of the visible products, for `generateStaticParams`. Tag: `catalogue`. */
export async function getProductSlugs(): Promise<string[]> {
  "use cache";
  cacheTag(CACHE_TAGS.catalogue);
  cacheLife({ stale: 300, revalidate: 900, expire: 86400 });
  return buildProductSlugs();
}
