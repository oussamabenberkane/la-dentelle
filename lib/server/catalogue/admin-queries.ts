import "server-only";
import { and, asc, count, eq, isNull, ne } from "drizzle-orm";
import { categories, labels, productLabels, products } from "@/db/schema";
import type { CategoryDTO, LabelDTO, ProductAdminDTO, ProductAvailability } from "@/lib/contracts/catalogue";
import { algiersDateKey } from "@/lib/contracts/opening-hours";
import { requireStaff } from "../auth/dal";
import { getDb } from "../db";
import { effectiveAvailability } from "./availability";
import { holds } from "./action-utils";
import { loadLabelLinks, loadSoldUnits, toCategoryDTO, toLabelDTO, toProductAdminDTO } from "./read";

/**
 * Back-office catalogue reads. NEVER cached (they reflect a just-saved edit, include archived and
 * hidden products and the stored availability), and each one authorizes inside: it throws `AuthError`
 * (`UNAUTHENTICATED` / `FORBIDDEN`) for a signed-out viewer or a wrong role, so a page must catch it
 * (`isAuthError`) and redirect.
 */

export interface CategoryAdminDTO extends CategoryDTO {
  sort: number;
  /** Products referencing it, archived ones included (they still block a deletion). */
  productCount: number;
}

export interface LabelAdminDTO extends LabelDTO {
  sort: number;
  productCount: number;
}

export interface AdminCatalogueDTO {
  /** Every product: active, hidden and archived, in display order. */
  products: ProductAdminDTO[];
  categories: CategoryAdminDTO[];
  labels: LabelAdminDTO[];
}

/** Compact row of the kitchen's "épuisé / disponible" screen. */
export interface AvailabilityItemDTO {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  /** Category id (slug). */
  category: string;
  /** First photo, when there is one. */
  image?: string;
  icon?: string;
  /** Effective availability today (a sold-out mark from a previous day reads `available`). */
  availability: ProductAvailability;
}

/** All products (incl. archived/hidden), categories and labels with usage counts. `catalogue:write`. */
export async function getAdminCatalogue(): Promise<AdminCatalogueDTO> {
  await requireStaff("catalogue:write");
  const db = getDb();
  const nowMs = Date.now();
  const today = algiersDateKey(nowMs);
  const [productRows, categoryRows, labelRows, links, sold, perCategory, perLabel] = await Promise.all([
    db.select().from(products).orderBy(asc(products.sort), asc(products.name)),
    db.select().from(categories).orderBy(asc(categories.sort), asc(categories.name)),
    db.select().from(labels).orderBy(asc(labels.sort), asc(labels.name)),
    loadLabelLinks(),
    loadSoldUnits(nowMs),
    db.select({ id: products.categoryId, n: count() }).from(products).groupBy(products.categoryId),
    db.select({ id: productLabels.labelId, n: count() }).from(productLabels).groupBy(productLabels.labelId),
  ]);
  const categoryCounts = new Map(perCategory.map((r) => [r.id, r.n]));
  const labelCounts = new Map(perLabel.map((r) => [r.id, r.n]));
  return {
    products: productRows.map((p) => toProductAdminDTO(p, links.get(p.id) ?? [], sold.get(p.slug) ?? 0, today)),
    categories: categoryRows.map((c) => ({ ...toCategoryDTO(c), sort: c.sort, productCount: categoryCounts.get(c.id) ?? 0 })),
    labels: labelRows.map((l) => ({ ...toLabelDTO(l), sort: l.sort, productCount: labelCounts.get(l.id) ?? 0 })),
  };
}

/** One product for the edit form (archived and hidden included), or null. `catalogue:write`. */
export async function getAdminProduct(id: string): Promise<ProductAdminDTO | null> {
  await requireStaff("catalogue:write");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = getDb();
  const [row] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!row) return null;
  const nowMs = Date.now();
  const [links, sold] = await Promise.all([loadLabelLinks([row.id]), loadSoldUnits(nowMs, [row.slug])]);
  return toProductAdminDTO(row, links.get(row.id) ?? [], sold.get(row.slug) ?? 0, algiersDateKey(nowMs));
}

/**
 * Products for the availability screen. `catalogue:availability` (the kitchen has it). A viewer who
 * also holds `catalogue:write` sees hidden products too (they may un-hide them); the kitchen does not.
 */
export async function getAvailabilityBoard(): Promise<AvailabilityItemDTO[]> {
  const viewer = await requireStaff("catalogue:availability");
  const includeHidden = holds(viewer, "catalogue:write");
  const today = algiersDateKey(Date.now());
  const rows = await getDb()
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      shortName: products.shortName,
      category: products.categoryId,
      images: products.images,
      icon: products.icon,
      availability: products.availability,
      soldOutOn: products.soldOutOn,
    })
    .from(products)
    .where(and(isNull(products.archivedAt), includeHidden ? undefined : ne(products.availability, "hidden")))
    .orderBy(asc(products.sort), asc(products.name));
  return rows.map((r) => {
    const item: AvailabilityItemDTO = {
      id: r.id,
      slug: r.slug,
      name: r.name,
      shortName: r.shortName,
      category: r.category,
      availability: effectiveAvailability(r.availability, r.soldOutOn, today),
    };
    if (r.images[0]) item.image = r.images[0];
    if (r.icon) item.icon = r.icon;
    return item;
  });
}
