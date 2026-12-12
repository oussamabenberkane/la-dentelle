import { z } from "zod";
import { PRODUCT_AVAILABILITIES, PRODUCT_POPUP_MODES, TONES, type ProductAvailability, type ProductPopupMode, type Tone } from "./enums";
import {
  dinarsSchema,
  iconNameSchema,
  imageSrcSchema,
  nullableText,
  looseText,
  slugSchema,
  text,
  uuidSchema,
} from "./primitives";

export type { ProductAvailability, ProductPopupMode, Tone };

/** Categories and labels are editable now, so their ids are plain slugs (was a closed union). */
export type CategoryId = string;
export type LabelId = string;

// ------------------------------------------------------------------ DTOs

export interface ProductTagDTO {
  /** Material Symbols name; omitted for text-only tags. */
  icon?: string;
  label: string;
}

export interface ProductSizeDTO {
  id: string;
  label: string;
  price: number;
}

/**
 * Mirrors today's `Product` minus `rating` / `reviews` (hidden in v1), plus `id`, `availability`
 * and a real `popularity`. Optional fields are omitted (not null) when empty, so existing
 * components keep working.
 */
export interface ProductDTO {
  id: string;
  slug: string;
  name: string;
  /** Arabic name, "" when not translated. */
  nameAr: string;
  /** Short name used on compact mobile cards. */
  shortName: string;
  /** Category id (slug). */
  category: CategoryId;
  /** Unit price in DA (the cheapest size when `sizes` is not empty). */
  price: number;
  /** Empty = single price. */
  sizes: ProductSizeDTO[];
  subtitle: string;
  description: string;
  story: string;
  badge?: string;
  origin: string;
  locality: string;
  pairing: string;
  unit?: string;
  /** Label ids, in display order. */
  labels: LabelId[];
  tags: ProductTagDTO[];
  /** Units sold over the last 30 days + the seed baseline (higher = more popular). */
  popularity: number;
  images: string[];
  /** Material Symbols name shown when the product has no photo (drinks). */
  icon?: string;
  ingredients: string[];
  allergens: string[];
  serves: string;
  /**
   * EFFECTIVE availability: `sold_out_today` is returned only while the sold-out date is today
   * (Algiers); otherwise the product reads `available`. Storefront lists exclude `hidden`.
   */
  availability: ProductAvailability;
  /** What the card button does (see `PRODUCT_POPUP_MODES`). */
  popupMode: ProductPopupMode;
}

export interface CategoryDTO {
  id: CategoryId;
  name: string;
  nameAr: string;
  short: string;
  icon: string;
}

export interface LabelDTO {
  id: LabelId;
  name: string;
  nameAr: string;
  /** Palette tone; the UI maps it to token classes. */
  tone: Tone;
  icon?: string;
}

export interface CatalogueDTO {
  products: ProductDTO[];
  categories: CategoryDTO[];
  labels: LabelDTO[];
}

/** Back-office view of a product (includes archived and hidden ones). */
export interface ProductAdminDTO extends ProductDTO {
  sort: number;
  popularityBaseline: number;
  /** Availability as stored (may be a stale `sold_out_today`). */
  storedAvailability: ProductAvailability;
  /** `YYYY-MM-DD` (Algiers) the product was marked sold out. */
  soldOutOn: string | null;
  /** Epoch ms, null when active. */
  archivedAt: number | null;
  updatedAt: number;
}

// ------------------------------------------------------------------ Inputs (admin)

const stringList = (label: string, itemMax: number, maxItems: number) =>
  z.array(text(label, itemMax)).max(maxItems, `${label} : ${maxItems} éléments maximum.`);

export const ProductTagInputSchema = z.object({
  icon: iconNameSchema.optional(),
  label: text("Libellé de l'étiquette", 40),
});

/** Create (no `id`) or update (with `id`) a product. */
export const ProductInputSchema = z.object({
  id: uuidSchema.optional(),
  slug: slugSchema,
  name: text("Nom", 120, 2),
  nameAr: looseText("Nom en arabe", 120),
  shortName: text("Nom court", 40),
  categoryId: slugSchema,
  price: dinarsSchema,
  sizes: z
    .array(z.object({ id: slugSchema, label: text("Nom de la taille", 20), price: dinarsSchema.min(1, "Le prix doit être supérieur à 0 DA.") }))
    .max(6, "6 tailles maximum.")
    .refine((s) => new Set(s.map((x) => x.id)).size === s.length, "Chaque taille doit avoir un nom différent.")
    .default([]),
  subtitle: looseText("Sous-titre", 80),
  description: looseText("Description", 600),
  story: looseText("Histoire", 2000),
  badge: nullableText("Badge", 30),
  origin: looseText("Origine", 60),
  locality: looseText("Localité", 60),
  pairing: looseText("Accompagnement", 80),
  unit: nullableText("Unité", 30),
  labelIds: z.array(slugSchema).max(10, "10 labels maximum.").default([]),
  tags: z.array(ProductTagInputSchema).max(6, "6 étiquettes maximum.").default([]),
  popularityBaseline: z.number().int().min(0).max(1000).default(0),
  images: z.array(imageSrcSchema).max(8, "8 photos maximum.").default([]),
  icon: iconNameSchema.nullish().transform((v) => v ?? null),
  ingredients: stringList("Ingrédient", 80, 30).default([]),
  allergens: stringList("Allergène", 40, 20).default([]),
  serves: looseText("Portions", 60),
  popupMode: z.enum(PRODUCT_POPUP_MODES).default("auto"),
});
export type ProductInput = z.input<typeof ProductInputSchema>;

export const SetProductAvailabilityInputSchema = z.object({
  id: uuidSchema,
  availability: z.enum(PRODUCT_AVAILABILITIES),
});
export type SetProductAvailabilityInput = z.input<typeof SetProductAvailabilityInputSchema>;

export const ReorderProductsInputSchema = z.object({ ids: z.array(uuidSchema).min(1).max(500) });
export type ReorderProductsInput = z.input<typeof ReorderProductsInputSchema>;

export const CategoryInputSchema = z.object({
  id: slugSchema,
  name: text("Nom", 60, 2),
  nameAr: looseText("Nom en arabe", 60),
  short: text("Nom court", 24),
  icon: iconNameSchema,
});
export type CategoryInput = z.input<typeof CategoryInputSchema>;

export const ReorderCategoriesInputSchema = z.object({ ids: z.array(slugSchema).min(1).max(50) });
export type ReorderCategoriesInput = z.input<typeof ReorderCategoriesInputSchema>;

export const LabelInputSchema = z.object({
  id: slugSchema,
  name: text("Nom", 40, 2),
  nameAr: looseText("Nom en arabe", 40),
  tone: z.enum(TONES),
  icon: iconNameSchema.nullish().transform((v) => v ?? null),
});
export type LabelInput = z.input<typeof LabelInputSchema>;
