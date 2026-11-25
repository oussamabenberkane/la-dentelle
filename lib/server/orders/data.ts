import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { deliveryZones, products } from "@/db/schema";
import type { Db, Tx } from "../db";
import type { PricingProduct } from "./pricing";

/**
 * Fresh reads of the money inputs (products and zones), straight from the tables. NEVER replace these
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
      image: r.images[0] ?? null,
      availability: r.availability,
      soldOutOn: r.soldOutOn,
      archived: r.archivedAt !== null,
    });
  }
  return map;
}

export interface ActiveZone {
  id: string;
  name: string;
  fee: number;
  etaMin: number;
  etaMax: number;
  lat: number;
  lng: number;
}

/** The zone only when it exists AND is active (an inactive zone cannot receive new orders). */
export async function loadActiveZone(db: Db | Tx, zoneId: string | null): Promise<ActiveZone | null> {
  if (!zoneId) return null;
  const [z] = await db
    .select({
      id: deliveryZones.id,
      name: deliveryZones.name,
      fee: deliveryZones.fee,
      etaMin: deliveryZones.etaMin,
      etaMax: deliveryZones.etaMax,
      lat: deliveryZones.lat,
      lng: deliveryZones.lng,
    })
    .from(deliveryZones)
    .where(and(eq(deliveryZones.id, zoneId), eq(deliveryZones.active, true)))
    .limit(1);
  return z ?? null;
}
