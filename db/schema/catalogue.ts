import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uuid,
} from "drizzle-orm/pg-core";
import type { ProductPopupMode } from "../../lib/contracts/enums";
import { availabilityEnum, toneEnum } from "./enums";
import { timestamps, tstz } from "./helpers";

export interface ProductTag {
  /** Material Symbols name; omitted for text-only tags. */
  icon?: string;
  label: string;
}

export interface ProductSize {
  /** Stable key sent by the cart ("l", "xl"). */
  id: string;
  label: string;
  /** Price in DA. */
  price: number;
}

export const categories = pgTable("categories", {
  /** Slug id, e.g. `sandwiches` (today's CategoryId). */
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** Arabic name; empty = the French one is shown. */
  nameAr: text("name_ar").notNull().default(""),
  /** Short name for compact chips ("Matlouh"). */
  short: text("short").notNull(),
  /** Material Symbols name. */
  icon: text("icon").notNull(),
  sort: integer("sort").notNull().default(0),
  ...timestamps(),
});

export const labels = pgTable("labels", {
  /** Slug id, e.g. `terroir`, `halal` (today's LabelId). */
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  nameAr: text("name_ar").notNull().default(""),
  /** Palette tone. The UI maps it to token classes; never store Tailwind classes here. */
  tone: toneEnum("tone").notNull(),
  /** Optional Material Symbols name (e.g. `star` for the signature label). */
  icon: text("icon"),
  sort: integer("sort").notNull().default(0),
  ...timestamps(),
});

/**
 * Products. Ratings and review counts are intentionally absent (hidden in v1).
 *
 * Availability: `sold_out_today` only counts while `sold_out_on` is today's date in Algiers
 * (UTC+1); from the next day the product is available again with no job needed. Queries compute
 * the effective availability: `sold_out_today AND sold_out_on = algiersToday()` -> sold out,
 * `sold_out_today` with another date -> available.
 */
export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    /** Arabic name; empty = the French one is shown. */
    nameAr: text("name_ar").notNull().default(""),
    /** Short name used on compact mobile cards. */
    shortName: text("short_name").notNull(),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    /** Unit price in DA. */
    price: integer("price").notNull(),
    /** Empty = single price. Otherwise the customer must pick one; `price` holds the cheapest. */
    sizes: jsonb("sizes")
      .$type<ProductSize[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    /** Small caption above the title ("Pain Matlouh au levain"). */
    subtitle: text("subtitle").notNull().default(""),
    description: text("description").notNull().default(""),
    /** Long-form description for the details page. */
    story: text("story").notNull().default(""),
    /** Badge on the image ("Signature", "Plat Mythique"). */
    badge: text("badge"),
    /** Provenance pill ("Terroir Algérois"). */
    origin: text("origin").notNull().default(""),
    /** Location on mobile cards ("Casbah, Alger"). */
    locality: text("locality").notNull().default(""),
    /** Footer caption on catalogue cards. */
    pairing: text("pairing").notNull().default(""),
    /** Unit caption under the price ("Coffret", "1 Coupe"). */
    unit: text("unit"),
    tags: jsonb("tags")
      .$type<ProductTag[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    prepMinutes: integer("prep_minutes").notNull().default(15),
    /** Seed popularity (today's 1–10 value); real popularity = units sold over 30 days + this. */
    popularityBaseline: integer("popularity_baseline").notNull().default(0),
    /** Photo paths (`/images/products/x.jpg`) or Vercel Blob URLs, in display order. */
    images: text("images")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Material Symbols name shown when the product has no photo (drinks). */
    icon: text("icon"),
    ingredients: text("ingredients")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    allergens: text("allergens")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    serves: text("serves").notNull().default(""),
    /** Card button behaviour: `auto` | `popup` | `page` (see `PRODUCT_POPUP_MODES`). */
    popupMode: text("popup_mode").$type<ProductPopupMode>().notNull().default("auto"),
    availability: availabilityEnum("availability").notNull().default("available"),
    /** Algiers calendar date (YYYY-MM-DD) the product was marked sold out; see the table comment. */
    soldOutOn: date("sold_out_on", { mode: "string" }),
    sort: integer("sort").notNull().default(0),
    archivedAt: tstz("archived_at"),
    ...timestamps(),
  },
  (t) => [
    check("products_price_check", sql`${t.price} >= 0`),
    check("products_prep_check", sql`${t.prepMinutes} >= 0`),
    check("products_popup_mode_check", sql`${t.popupMode} in ('auto', 'popup', 'page')`),
    index("products_category_sort_idx").on(t.categoryId, t.sort),
    index("products_availability_idx").on(t.availability),
    index("products_archived_idx").on(t.archivedAt),
  ],
);

export const productLabels = pgTable(
  "product_labels",
  {
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    labelId: text("label_id")
      .notNull()
      .references(() => labels.id, { onDelete: "cascade" }),
    /** Display order of the labels on the product. */
    sort: integer("sort").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.productId, t.labelId] }), index("product_labels_label_idx").on(t.labelId)],
);
