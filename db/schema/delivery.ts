import { sql } from "drizzle-orm";
import { boolean, check, doublePrecision, index, integer, pgTable, text } from "drizzle-orm/pg-core";
import { timestamps } from "./helpers";

/** Delivery zones ("communes"): per-zone fee, ETA window and map point. */
export const deliveryZones = pgTable(
  "delivery_zones",
  {
    /** Slug id, e.g. `hydra`, `el-biar` (same ids as today's COMMUNES). */
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    /** Lowercase, accent-free search words for the delivery estimator. */
    aliases: text("aliases")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Delivery fee in DA. */
    fee: integer("fee").notNull().default(600),
    etaMin: integer("eta_min").notNull(),
    etaMax: integer("eta_max").notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    active: boolean("active").notNull().default(true),
    sort: integer("sort").notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    check("delivery_zones_fee_check", sql`${t.fee} >= 0`),
    check("delivery_zones_eta_check", sql`${t.etaMin} > 0 and ${t.etaMax} >= ${t.etaMin}`),
    index("delivery_zones_active_sort_idx").on(t.active, t.sort),
  ],
);
