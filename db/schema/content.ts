import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgTable, primaryKey, smallint, text, uuid } from "drizzle-orm/pg-core";
import { products } from "./catalogue";
import { toneEnum } from "./enums";
import { timestamps } from "./helpers";

/** Home hero carousel. Badge and CTA styling come from `badge_tone` (a palette tone, never classes). */
export const heroSlides = pgTable(
  "hero_slides",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** `/images/...` path or Vercel Blob URL. */
    image: text("image").notNull(),
    alt: text("alt").notNull(),
    badgeIcon: text("badge_icon"),
    badgeLabel: text("badge_label").notNull(),
    badgeTone: toneEnum("badge_tone").notNull().default("secondary"),
    title: text("title").notNull(),
    titleAr: text("title_ar").notNull().default(""),
    text: text("text").notNull(),
    ctaLabel: text("cta_label").notNull(),
    ctaLabelAr: text("cta_label_ar").notNull().default(""),
    ctaHref: text("cta_href").notNull(),
    secondaryCtaLabel: text("secondary_cta_label"),
    secondaryCtaHref: text("secondary_cta_href"),
    noteIcon: text("note_icon"),
    noteLabel: text("note_label"),
    sort: integer("sort").notNull().default(0),
    active: boolean("active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [index("hero_slides_active_sort_idx").on(t.active, t.sort)],
);

/** Singleton row (id = 1): the thin ribbon above the hero. */
export const promoRibbon = pgTable(
  "promo_ribbon",
  {
    id: smallint("id").primaryKey().default(1),
    tag: text("tag").notNull(),
    text: text("text").notNull(),
    active: boolean("active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [check("promo_ribbon_singleton_check", sql`${t.id} = 1`)],
);

/** Home-page product sections (today: sandwiches, douceurs, plats-signatures). */
export const homeSections = pgTable(
  "home_sections",
  {
    /** Anchor key, e.g. `sandwiches` (used as the section id and in `/#key` links). */
    key: text("key").primaryKey(),
    kicker: text("kicker").notNull(),
    kickerTone: toneEnum("kicker_tone").notNull().default("secondary"),
    title: text("title").notNull(),
    titleAr: text("title_ar").notNull().default(""),
    text: text("text").notNull().default(""),
    metaIcon: text("meta_icon"),
    metaText: text("meta_text"),
    asideText: text("aside_text"),
    asideHref: text("aside_href"),
    sort: integer("sort").notNull().default(0),
    active: boolean("active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [index("home_sections_active_sort_idx").on(t.active, t.sort)],
);

export const homeSectionProducts = pgTable(
  "home_section_products",
  {
    sectionKey: text("section_key")
      .notNull()
      .references(() => homeSections.key, { onDelete: "cascade", onUpdate: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.sectionKey, t.productId] }), index("home_section_products_product_idx").on(t.productId)],
);
