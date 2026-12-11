import "server-only";
import { inArray } from "drizzle-orm";
import { products } from "@/db/schema";
import type { Db, Tx } from "../db";
import type { PricingProduct } from "./pricing";

/**
 * Fresh reads of the money inputs (products), straight from the tables. NEVER replace these
 * by the cached catalogue reads: a price must be the one in the database at the moment of the order.
 */

export async function loadPricingProducts(db: Db | Tx, slugs: readonly string[]): Promise<Map<string, PricingProduct>> {
  const map = new Map<string, PricingProduct>();
  if (slugs.length === 0) return map;
  const rows = await db
    .select({
      slug: products.slug,
      name: products.name,
      price: products.price,
      sizes: products.sizes,
      images: products.images,
      availability: products.availability,
      soldOutOn: products.soldOutOn,
      archivedAt: products.archivedAt,
    })
    .from(products)
    .where(inArray(products.slug, [...slugs]));
  for (const r of rows) {
    map.set(r.slug, {
      slug: r.slug,
      name: r.name,
      price: r.price,
      sizes: r.sizes,
      image: r.images[0] ?? null,
      availability: r.availability,
      soldOutOn: r.soldOutOn,
      archived: r.archivedAt !== null,
    });
  }
  return map;
}

