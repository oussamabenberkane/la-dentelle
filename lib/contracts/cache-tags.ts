/**
 * Cache tag names (ORCHESTRATION §3.4). Only these constants/builders may be passed to `cacheTag`,
 * `updateTag` and `revalidateTag`. Never put personal data in a tag (user ids are opaque).
 *
 * Live order status and courier GPS are never cached.
 */
export const CACHE_TAGS = {
  /** All products, categories and labels. */
  catalogue: "catalogue",
  /** Delivery zones. */
  zones: "zones",
  /** Opening hours, closures, pause, free-delivery threshold, restaurant info. */
  settings: "settings",
  /** Hero slides, promo ribbon, home sections. */
  contentHome: "content:home",
  /** Public promo codes showcased on the home page (banner). */
  promosShowcase: "promos:showcase",
} as const;

export type StaticCacheTag = (typeof CACHE_TAGS)[keyof typeof CACHE_TAGS];

export const productTag = (slug: string) => `product:${slug}` as const;
export const ordersUserTag = (userId: string) => `orders:user:${userId}` as const;
export const promosUserTag = (userId: string) => `promos:user:${userId}` as const;

export type CacheTag =
  | StaticCacheTag
  | ReturnType<typeof productTag>
  | ReturnType<typeof ordersUserTag>
  | ReturnType<typeof promosUserTag>;
