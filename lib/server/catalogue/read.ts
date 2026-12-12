import "server-only";
import { and, asc, eq, gte, inArray, isNull, ne, notInArray, sql } from "drizzle-orm";
import { categories, labels, orderLines, orders, productLabels, products } from "@/db/schema";
import type {
  CatalogueDTO,
  CategoryDTO,
  LabelDTO,
  ProductAdminDTO,
  ProductDTO,
} from "@/lib/contracts/catalogue";
import { getDb } from "../db";
import { effectiveAvailability } from "./availability";
import { algiersDateKey } from "@/lib/contracts/opening-hours";

/**
 * Uncached catalogue builders. They take `nowMs` explicitly (never read the clock themselves), so the
 * `'use cache'` wrappers in `queries.ts` and the admin reads share one implementation, and the
 * availability reset can be verified with an injected date.
 */

export const POPULARITY_WINDOW_DAYS = 30;
const DAY_MS = 86_400_000;

/** Orders that never produced a sale do not count towards popularity. */
const NON_SALE_STATUSES: ("annulee" | "refusee")[] = ["annulee", "refusee"];

type ProductRow = typeof products.$inferSelect;
type CategoryRow = typeof categories.$inferSelect;
type LabelRow = typeof labels.$inferSelect;

/** Units sold per product slug over the last 30 days (non-cancelled, non-refused orders). */
export async function loadSoldUnits(nowMs: number, slugs?: readonly string[]): Promise<Map<string, number>> {
  if (slugs && slugs.length === 0) return new Map();
  const since = new Date(nowMs - POPULARITY_WINDOW_DAYS * DAY_MS);
  const rows = await getDb()
    .select({
      slug: orderLines.productSlug,
      units: sql<number>`coalesce(sum(${orderLines.quantity}), 0)::int`,
    })
    .from(orderLines)
    .innerJoin(orders, eq(orders.id, orderLines.orderId))
    .where(
      and(
        gte(orders.createdAt, since),
        notInArray(orders.status, NON_SALE_STATUSES),
        slugs ? inArray(orderLines.productSlug, [...slugs]) : undefined,
      ),
    )
    .groupBy(orderLines.productSlug);
  return new Map(rows.map((r) => [r.slug, Number(r.units)]));
}

/** Label ids per product, in display order. */
async function loadLabelLinks(productIds?: readonly string[]): Promise<Map<string, string[]>> {
  if (productIds && productIds.length === 0) return new Map();
  const rows = await getDb()
    .select({ productId: productLabels.productId, labelId: productLabels.labelId })
    .from(productLabels)
    .where(productIds ? inArray(productLabels.productId, [...productIds]) : undefined)
    .orderBy(asc(productLabels.sort), asc(productLabels.labelId));
  const out = new Map<string, string[]>();
  for (const r of rows) {
    const list = out.get(r.productId);
    if (list) list.push(r.labelId);
    else out.set(r.productId, [r.labelId]);
  }
  return out;
}

export function toProductDTO(row: ProductRow, labelIds: string[], soldUnits: number, todayKey: string): ProductDTO {
  const dto: ProductDTO = {
    id: row.id,
    slug: row.slug,
    name: row.name,
    nameAr: row.nameAr,
    shortName: row.shortName,
    category: row.categoryId,
    price: row.price,
    sizes: row.sizes,
    subtitle: row.subtitle,
    description: row.description,
    story: row.story,
    origin: row.origin,
    locality: row.locality,
    pairing: row.pairing,
    labels: labelIds,
    tags: row.tags.map((t) => (t.icon ? { icon: t.icon, label: t.label } : { label: t.label })),
    popularity: row.popularityBaseline + soldUnits,
    images: row.images,
    ingredients: row.ingredients,
    allergens: row.allergens,
    serves: row.serves,
    availability: effectiveAvailability(row.availability, row.soldOutOn, todayKey),
    popupMode: row.popupMode,
  };
  // Optional fields are omitted (not null) when empty, like the mock `Product`.
  if (row.badge) dto.badge = row.badge;
  if (row.unit) dto.unit = row.unit;
  if (row.icon) dto.icon = row.icon;
  return dto;
}

export function toProductAdminDTO(row: ProductRow, labelIds: string[], soldUnits: number, todayKey: string): ProductAdminDTO {
  return {
    ...toProductDTO(row, labelIds, soldUnits, todayKey),
    sort: row.sort,
    popularityBaseline: row.popularityBaseline,
    storedAvailability: row.availability,
    soldOutOn: row.soldOutOn,
    archivedAt: row.archivedAt ? row.archivedAt.getTime() : null,
    updatedAt: row.updatedAt.getTime(),
  };
}

export const toCategoryDTO = (c: CategoryRow): CategoryDTO => ({ id: c.id, name: c.name, nameAr: c.nameAr, short: c.short, icon: c.icon });

export const toLabelDTO = (l: LabelRow): LabelDTO => {
  const dto: LabelDTO = { id: l.id, name: l.name, nameAr: l.nameAr, tone: l.tone };
  if (l.icon) dto.icon = l.icon;
  return dto;
};

/** Storefront-visible rows: not archived, not hidden. */
const visible = () => and(isNull(products.archivedAt), ne(products.availability, "hidden"));

/**
 * The whole storefront catalogue. Hidden and archived products are excluded; `sold_out_today` from a
 * previous Algiers day reads as `available`. Categories without a visible product are left out
 * (an empty chip is useless to a diner); labels are all returned.
 */
export async function buildCatalogue(nowMs: number): Promise<CatalogueDTO> {
  const db = getDb();
  const today = algiersDateKey(nowMs);
  const [productRows, categoryRows, labelRows, links, sold] = await Promise.all([
    db.select().from(products).where(visible()).orderBy(asc(products.sort), asc(products.name)),
    db.select().from(categories).orderBy(asc(categories.sort), asc(categories.name)),
    db.select().from(labels).orderBy(asc(labels.sort), asc(labels.name)),
    loadLabelLinks(),
    loadSoldUnits(nowMs),
  ]);
  const used = new Set(productRows.map((p) => p.categoryId));
  return {
    products: productRows.map((p) => toProductDTO(p, links.get(p.id) ?? [], sold.get(p.slug) ?? 0, today)),
    categories: categoryRows.filter((c) => used.has(c.id)).map(toCategoryDTO),
    labels: labelRows.map(toLabelDTO),
  };
}

/** One visible product, or null when it does not exist, is archived or hidden. */
export async function buildProduct(slug: string, nowMs: number): Promise<ProductDTO | null> {
  const [row] = await getDb()
    .select()
    .from(products)
    .where(and(eq(products.slug, slug), visible()))
    .limit(1);
  if (!row) return null;
  const [links, sold] = await Promise.all([loadLabelLinks([row.id]), loadSoldUnits(nowMs, [slug])]);
  return toProductDTO(row, links.get(row.id) ?? [], sold.get(slug) ?? 0, algiersDateKey(nowMs));
}

/** Slugs of the visible products (for `generateStaticParams`). */
export async function buildProductSlugs(): Promise<string[]> {
  const rows = await getDb()
    .select({ slug: products.slug })
    .from(products)
    .where(visible())
    .orderBy(asc(products.sort), asc(products.name));
  return rows.map((r) => r.slug);
}

export { loadLabelLinks };
