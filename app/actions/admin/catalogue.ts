"use server";

import { and, asc, count, eq, inArray, max, sql } from "drizzle-orm";
import { after } from "next/server";
import { categories, labels, productLabels, products } from "@/db/schema";
import { CACHE_TAGS, productTag, type CacheTag } from "@/lib/contracts/cache-tags";
import {
  CategoryInputSchema,
  LabelInputSchema,
  ProductInputSchema,
  ReorderCategoriesInputSchema,
  ReorderProductsInputSchema,
  SetProductAvailabilityInputSchema,
  type CategoryDTO,
  type CategoryInput,
  type LabelDTO,
  type LabelInput,
  type ProductInput,
  type ReorderCategoriesInput,
  type ReorderProductsInput,
  type SetProductAvailabilityInput,
} from "@/lib/contracts/catalogue";
import { fail, failValidation, ok, type ActionResult } from "@/lib/contracts/result";
import { slugSchema, uuidSchema } from "@/lib/contracts/primitives";
import { writeAudit } from "@/lib/server/audit";
import { requireStaff } from "@/lib/server/auth/dal";
import { guard } from "@/lib/server/auth/errors";
import { algiersToday } from "@/lib/server/catalogue/availability";
import {
  changedFields,
  holds,
  invalidate,
  isForeignKeyViolation,
  isUniqueViolation,
  orderCase,
} from "@/lib/server/catalogue/action-utils";
import { getDb } from "@/lib/server/db";
import { deleteOrphanedBlobs, removedImages } from "@/lib/server/uploads/delete";
import { imageFieldErrors, IMAGE_SRC_MESSAGE } from "@/lib/server/uploads/urls";

/**
 * Catalogue mutations (products, categories, labels). Every action: authorize (`requireStaff`) ->
 * zod parse -> DB write (one transaction when several rows change, audit row inside it) ->
 * `updateTag` for every affected tag -> `ActionResult`.
 *
 * `catalogue:write` for everything except `setProductAvailability`, which the kitchen may call
 * (`catalogue:availability`) for "épuisé aujourd'hui" / "disponible". Hiding a product, or showing a
 * hidden one again, also needs `catalogue:write` (§3.3 describes the kitchen permission as
 * épuisé/disponible only).
 */

type ProductRow = typeof products.$inferSelect;

const NOT_FOUND_PRODUCT = "Ce produit n'existe plus. Actualisez la page.";
const SAVE_FAILED = "Certains champs sont incorrects. Vérifiez-les et réessayez.";

/** Accepts the array (as in §3.5) or the `{ ids }` object of the zod schema. */
const asIds = (input: unknown): unknown => (Array.isArray(input) ? { ids: input } : input);

function comparableProduct(
  v: {
    slug: string;
    name: string;
    nameAr: string;
    shortName: string;
    categoryId: string;
    price: number;
    sizes: { id: string; label: string; price: number }[];
    subtitle: string;
    description: string;
    story: string;
    badge: string | null;
    origin: string;
    locality: string;
    pairing: string;
    unit: string | null;
    tags: { icon?: string; label: string }[];
    popularityBaseline: number;
    images: string[];
    icon: string | null;
    ingredients: string[];
    allergens: string[];
    serves: string;
    popupMode: string;
  },
  labelIds: string[],
): Record<string, unknown> {
  return { ...v, labelIds };
}

// ------------------------------------------------------------------ products

export async function upsertProduct(input: ProductInput): Promise<ActionResult<{ id: string; slug: string }>> {
  return guard(async () => {
    const actor = await requireStaff("catalogue:write");
    const parsed = ProductInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const data = parsed.data;

    const fieldErrors: Record<string, string> = { ...imageFieldErrors(data.images, "images") };
    if (data.price <= 0) fieldErrors.price = "Le prix doit être supérieur à 0 DA.";
    if (Object.keys(fieldErrors).length > 0) {
      return fail("VALIDATION", fieldErrors.images !== undefined ? IMAGE_SRC_MESSAGE : SAVE_FAILED, fieldErrors);
    }

    const labelIds = [...new Set(data.labelIds)];
    const values = {
      slug: data.slug,
      name: data.name,
      nameAr: data.nameAr,
      shortName: data.shortName,
      categoryId: data.categoryId,
      price: data.sizes.length > 0 ? Math.min(...data.sizes.map((s) => s.price)) : data.price,
      sizes: data.sizes,
      subtitle: data.subtitle,
      description: data.description,
      story: data.story,
      badge: data.badge,
      origin: data.origin,
      locality: data.locality,
      pairing: data.pairing,
      unit: data.unit,
      tags: data.tags.map((t) => (t.icon ? { icon: t.icon, label: t.label } : { label: t.label })),
      popularityBaseline: data.popularityBaseline,
      images: data.images,
      icon: data.icon,
      ingredients: data.ingredients,
      allergens: data.allergens,
      serves: data.serves,
      popupMode: data.popupMode,
    };

    try {
      const outcome = await getDb().transaction(async (tx) => {
        const [category] = await tx.select({ id: categories.id }).from(categories).where(eq(categories.id, data.categoryId)).limit(1);
        if (!category) {
          return { failure: fail("VALIDATION", SAVE_FAILED, { categoryId: "Cette catégorie n'existe pas." }) };
        }
        if (labelIds.length > 0) {
          const found = await tx.select({ id: labels.id }).from(labels).where(inArray(labels.id, labelIds));
          if (found.length !== labelIds.length) {
            return { failure: fail("VALIDATION", SAVE_FAILED, { labelIds: "Un des labels choisis n'existe plus." }) };
          }
        }

        let row: ProductRow;
        let before: Record<string, unknown> | null = null;
        let oldSlug: string | null = null;
        let removed: string[] = [];

        if (data.id) {
          const [current] = await tx.select().from(products).where(eq(products.id, data.id)).for("update");
          if (!current) return { failure: fail("NOT_FOUND", NOT_FOUND_PRODUCT) };
          if (current.archivedAt) {
            return { failure: fail("CONFLICT", "Ce produit est archivé. Restaurez-le avant de le modifier.") };
          }
          const currentLabels = await tx
            .select({ labelId: productLabels.labelId })
            .from(productLabels)
            .where(eq(productLabels.productId, current.id))
            .orderBy(asc(productLabels.sort));
          before = comparableProduct(current, currentLabels.map((l) => l.labelId));
          oldSlug = current.slug !== data.slug ? current.slug : null;
          removed = removedImages(current.images, data.images);
          [row] = await tx.update(products).set(values).where(eq(products.id, current.id)).returning();
        } else {
          const [{ top }] = await tx.select({ top: max(products.sort) }).from(products);
          [row] = await tx
            .insert(products)
            .values({ ...values, sort: (top ?? -1) + 1 })
            .returning();
        }

        await tx.delete(productLabels).where(eq(productLabels.productId, row.id));
        if (labelIds.length > 0) {
          await tx.insert(productLabels).values(labelIds.map((labelId, i) => ({ productId: row.id, labelId, sort: i })));
        }

        const after = comparableProduct(row, labelIds);
        await writeAudit({
          actor,
          action: before ? "product.update" : "product.create",
          entity: "product",
          entityId: row.id,
          diff: before ? { slug: row.slug, changes: changedFields(before, after) } : { slug: row.slug, name: row.name, price: row.price },
          tx,
        });
        return { failure: null, row, oldSlug, removed };
      });

      if (outcome.failure) return outcome.failure;

      const tags: CacheTag[] = [CACHE_TAGS.catalogue, productTag(outcome.row.slug)];
      if (outcome.oldSlug) tags.push(productTag(outcome.oldSlug));
      invalidate(tags);
      if (outcome.removed.length > 0) after(() => deleteOrphanedBlobs(outcome.removed));
      return ok({ id: outcome.row.id, slug: outcome.row.slug });
    } catch (error) {
      if (isUniqueViolation(error)) {
        return fail("CONFLICT", "Ce lien (identifiant) est déjà utilisé par un autre produit, archivé ou non.", {
          slug: "Ce lien est déjà utilisé. Choisissez-en un autre.",
        });
      }
      if (isForeignKeyViolation(error)) {
        return fail("VALIDATION", SAVE_FAILED, { categoryId: "Cette catégorie n'existe pas." });
      }
      throw error;
    }
  });
}

/** Archives a product (soft delete: it disappears from the storefront, orders keep their snapshot). */
export async function archiveProduct(id: string): Promise<ActionResult<{ id: string }>> {
  return guard(async () => {
    const actor = await requireStaff("catalogue:write");
    const parsed = uuidSchema.safeParse(id);
    if (!parsed.success) return failValidation(parsed.error);

    const outcome = await getDb().transaction(async (tx) => {
      const [current] = await tx.select().from(products).where(eq(products.id, parsed.data)).for("update");
      if (!current) return null;
      if (!current.archivedAt) {
        await tx.update(products).set({ archivedAt: new Date() }).where(eq(products.id, current.id));
        await writeAudit({ actor, action: "product.archive", entity: "product", entityId: current.id, diff: { slug: current.slug }, tx });
      }
      return current;
    });
    if (!outcome) return fail("NOT_FOUND", NOT_FOUND_PRODUCT);

    invalidate([CACHE_TAGS.catalogue, productTag(outcome.slug)]);
    return ok({ id: outcome.id });
  });
}

/** Brings an archived product back (not in §3.5: needed because an archived product still owns its slug). */
export async function restoreProduct(id: string): Promise<ActionResult<{ id: string; slug: string }>> {
  return guard(async () => {
    const actor = await requireStaff("catalogue:write");
    const parsed = uuidSchema.safeParse(id);
    if (!parsed.success) return failValidation(parsed.error);

    const outcome = await getDb().transaction(async (tx) => {
      const [current] = await tx.select().from(products).where(eq(products.id, parsed.data)).for("update");
      if (!current) return null;
      if (current.archivedAt) {
        await tx.update(products).set({ archivedAt: null }).where(eq(products.id, current.id));
        await writeAudit({ actor, action: "product.restore", entity: "product", entityId: current.id, diff: { slug: current.slug }, tx });
      }
      return current;
    });
    if (!outcome) return fail("NOT_FOUND", NOT_FOUND_PRODUCT);

    invalidate([CACHE_TAGS.catalogue, productTag(outcome.slug)]);
    return ok({ id: outcome.id, slug: outcome.slug });
  });
}

/**
 * Épuisé aujourd'hui / disponible / masqué. `sold_out_today` stores today's Algiers date, so the
 * product reads available again from the next Algiers day with no job (see availability.ts).
 */
export async function setProductAvailability(
  input: SetProductAvailabilityInput,
): Promise<ActionResult<{ id: string; availability: SetProductAvailabilityInput["availability"] }>> {
  return guard(async () => {
    const actor = await requireStaff("catalogue:availability");
    const parsed = SetProductAvailabilityInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const { id, availability } = parsed.data;

    const outcome = await getDb().transaction(async (tx) => {
      const [current] = await tx.select().from(products).where(eq(products.id, id)).for("update");
      if (!current || current.archivedAt) return { failure: fail("NOT_FOUND", NOT_FOUND_PRODUCT) };
      // Hiding / un-hiding changes what is on the menu: that is an editor's call, not the kitchen's.
      if ((availability === "hidden" || current.availability === "hidden") && !holds(actor, "catalogue:write")) {
        return { failure: fail("FORBIDDEN", "Seuls les responsables peuvent masquer un produit ou le réafficher.") };
      }
      await tx
        .update(products)
        .set({ availability, soldOutOn: availability === "sold_out_today" ? algiersToday() : null })
        .where(eq(products.id, id));
      await writeAudit({
        actor,
        action: "product.availability",
        entity: "product",
        entityId: id,
        diff: { slug: current.slug, from: current.availability, to: availability },
        tx,
      });
      return { failure: null, slug: current.slug };
    });
    if (outcome.failure) return outcome.failure;

    invalidate([CACHE_TAGS.catalogue, productTag(outcome.slug)]);
    return ok({ id, availability });
  });
}

/** Display order of the products: pass the ids in the new order (the full list, archived ones included). */
export async function reorderProducts(input: ReorderProductsInput | string[]): Promise<ActionResult<{ count: number }>> {
  return guard(async () => {
    const actor = await requireStaff("catalogue:write");
    const parsed = ReorderProductsInputSchema.safeParse(asIds(input));
    if (!parsed.success) return failValidation(parsed.error);
    const { ids } = parsed.data;
    if (new Set(ids).size !== ids.length) return fail("VALIDATION", "La liste contient un produit en double.");

    const outcome = await getDb().transaction(async (tx) => {
      const existing = await tx.select({ id: products.id }).from(products).where(inArray(products.id, ids));
      if (existing.length !== ids.length) return false;
      await tx.update(products).set({ sort: orderCase(products.id, ids) }).where(inArray(products.id, ids));
      await writeAudit({ actor, action: "product.reorder", entity: "product", diff: { count: ids.length }, tx });
      return true;
    });
    if (!outcome) return fail("NOT_FOUND", "Un des produits n'existe plus. Actualisez la page.");

    invalidate([CACHE_TAGS.catalogue]);
    return ok({ count: ids.length });
  });
}

// ------------------------------------------------------------------ categories

export async function upsertCategory(input: CategoryInput): Promise<ActionResult<CategoryDTO>> {
  return guard(async () => {
    const actor = await requireStaff("catalogue:write");
    const parsed = CategoryInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const data = parsed.data;

    try {
      const row = await getDb().transaction(async (tx) => {
        const [current] = await tx.select().from(categories).where(eq(categories.id, data.id)).for("update");
        let saved: typeof categories.$inferSelect;
        if (current) {
          [saved] = await tx
            .update(categories)
            .set({ name: data.name, nameAr: data.nameAr, short: data.short, icon: data.icon })
            .where(eq(categories.id, data.id))
            .returning();
        } else {
          const [{ top }] = await tx.select({ top: max(categories.sort) }).from(categories);
          [saved] = await tx
            .insert(categories)
            .values({ id: data.id, name: data.name, nameAr: data.nameAr, short: data.short, icon: data.icon, sort: (top ?? -1) + 1 })
            .returning();
        }
        await writeAudit({
          actor,
          action: current ? "category.update" : "category.create",
          entity: "category",
          entityId: saved.id,
          diff: current
            ? changedFields({ name: current.name, nameAr: current.nameAr, short: current.short, icon: current.icon }, { name: saved.name, nameAr: saved.nameAr, short: saved.short, icon: saved.icon })
            : { name: saved.name },
          tx,
        });
        return saved;
      });
      invalidate([CACHE_TAGS.catalogue]);
      return ok({ id: row.id, name: row.name, nameAr: row.nameAr, short: row.short, icon: row.icon });
    } catch (error) {
      if (isUniqueViolation(error)) return fail("CONFLICT", "Cet identifiant de catégorie existe déjà.", { id: "Identifiant déjà utilisé." });
      throw error;
    }
  });
}

/** Refused while any product (archived ones included) still uses the category. */
export async function deleteCategory(id: string): Promise<ActionResult<{ id: string }>> {
  return guard(async () => {
    const actor = await requireStaff("catalogue:write");
    const parsed = slugSchema.safeParse(id);
    if (!parsed.success) return failValidation(parsed.error);

    try {
      const outcome = await getDb().transaction(async (tx) => {
        const [current] = await tx.select().from(categories).where(eq(categories.id, parsed.data)).for("update");
        if (!current) return { failure: fail("NOT_FOUND", "Cette catégorie n'existe plus.") };
        const [{ n: used }] = await tx.select({ n: count() }).from(products).where(eq(products.categoryId, current.id));
        if (used > 0) {
          const [{ n: active }] = await tx
            .select({ n: count() })
            .from(products)
            .where(and(eq(products.categoryId, current.id), sql`${products.archivedAt} is null`));
          return {
            failure: fail(
              "CONFLICT",
              active > 0
                ? `Impossible de supprimer « ${current.name} » : ${active} produit${active > 1 ? "s" : ""} l'utilise${active > 1 ? "nt" : ""} encore. Déplacez-les d'abord dans une autre catégorie.`
                : `Impossible de supprimer « ${current.name} » : ${used} produit${used > 1 ? "s" : ""} archivé${used > 1 ? "s" : ""} y ${used > 1 ? "sont" : "est"} encore rattaché${used > 1 ? "s" : ""}. Déplacez-les dans une autre catégorie.`,
            ),
          };
        }
        await tx.delete(categories).where(eq(categories.id, current.id));
        await writeAudit({ actor, action: "category.delete", entity: "category", entityId: current.id, diff: { name: current.name }, tx });
        return { failure: null, id: current.id };
      });
      if (outcome.failure) return outcome.failure;
      invalidate([CACHE_TAGS.catalogue]);
      return ok({ id: outcome.id });
    } catch (error) {
      // A product slipped in between the check and the delete: the FK (restrict) still protects us.
      if (isForeignKeyViolation(error)) return fail("CONFLICT", "Des produits utilisent encore cette catégorie.");
      throw error;
    }
  });
}

export async function reorderCategories(input: ReorderCategoriesInput | string[]): Promise<ActionResult<{ count: number }>> {
  return guard(async () => {
    const actor = await requireStaff("catalogue:write");
    const parsed = ReorderCategoriesInputSchema.safeParse(asIds(input));
    if (!parsed.success) return failValidation(parsed.error);
    const { ids } = parsed.data;
    if (new Set(ids).size !== ids.length) return fail("VALIDATION", "La liste contient une catégorie en double.");

    const done = await getDb().transaction(async (tx) => {
      const existing = await tx.select({ id: categories.id }).from(categories).where(inArray(categories.id, ids));
      if (existing.length !== ids.length) return false;
      await tx.update(categories).set({ sort: orderCase(categories.id, ids) }).where(inArray(categories.id, ids));
      await writeAudit({ actor, action: "category.reorder", entity: "category", diff: { count: ids.length }, tx });
      return true;
    });
    if (!done) return fail("NOT_FOUND", "Une des catégories n'existe plus. Actualisez la page.");

    invalidate([CACHE_TAGS.catalogue]);
    return ok({ count: ids.length });
  });
}

// ------------------------------------------------------------------ labels

export async function upsertLabel(input: LabelInput): Promise<ActionResult<LabelDTO>> {
  return guard(async () => {
    const actor = await requireStaff("catalogue:write");
    const parsed = LabelInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const data = parsed.data;

    try {
      const row = await getDb().transaction(async (tx) => {
        const [current] = await tx.select().from(labels).where(eq(labels.id, data.id)).for("update");
        let saved: typeof labels.$inferSelect;
        if (current) {
          [saved] = await tx
            .update(labels)
            .set({ name: data.name, nameAr: data.nameAr, tone: data.tone, icon: data.icon })
            .where(eq(labels.id, data.id))
            .returning();
        } else {
          const [{ top }] = await tx.select({ top: max(labels.sort) }).from(labels);
          [saved] = await tx
            .insert(labels)
            .values({ id: data.id, name: data.name, nameAr: data.nameAr, tone: data.tone, icon: data.icon, sort: (top ?? -1) + 1 })
            .returning();
        }
        await writeAudit({
          actor,
          action: current ? "label.update" : "label.create",
          entity: "label",
          entityId: saved.id,
          diff: current
            ? changedFields({ name: current.name, nameAr: current.nameAr, tone: current.tone, icon: current.icon }, { name: saved.name, nameAr: saved.nameAr, tone: saved.tone, icon: saved.icon })
            : { name: saved.name, tone: saved.tone },
          tx,
        });
        return saved;
      });
      invalidate([CACHE_TAGS.catalogue]);
      const dto: LabelDTO = { id: row.id, name: row.name, nameAr: row.nameAr, tone: row.tone };
      if (row.icon) dto.icon = row.icon;
      return ok(dto);
    } catch (error) {
      if (isUniqueViolation(error)) return fail("CONFLICT", "Cet identifiant de label existe déjà.", { id: "Identifiant déjà utilisé." });
      throw error;
    }
  });
}

/** Deletes a label and detaches it from every product that carried it. */
export async function deleteLabel(id: string): Promise<ActionResult<{ id: string; detachedFrom: number }>> {
  return guard(async () => {
    const actor = await requireStaff("catalogue:write");
    const parsed = slugSchema.safeParse(id);
    if (!parsed.success) return failValidation(parsed.error);

    const outcome = await getDb().transaction(async (tx) => {
      const [current] = await tx.select().from(labels).where(eq(labels.id, parsed.data)).for("update");
      if (!current) return null;
      const carriers = await tx
        .select({ slug: products.slug })
        .from(productLabels)
        .innerJoin(products, eq(products.id, productLabels.productId))
        .where(eq(productLabels.labelId, current.id));
      await tx.delete(productLabels).where(eq(productLabels.labelId, current.id));
      await tx.delete(labels).where(eq(labels.id, current.id));
      await writeAudit({
        actor,
        action: "label.delete",
        entity: "label",
        entityId: current.id,
        diff: { name: current.name, detachedFrom: carriers.length },
        tx,
      });
      return { id: current.id, slugs: carriers.map((c) => c.slug) };
    });
    if (!outcome) return fail("NOT_FOUND", "Ce label n'existe plus.");

    // Their ProductDTO.labels changed: refresh those product entries as well as the lists.
    invalidate([CACHE_TAGS.catalogue, ...outcome.slugs.map(productTag)]);
    return ok({ id: outcome.id, detachedFrom: outcome.slugs.length });
  });
}
