import { sql } from "drizzle-orm";
import { boolean, check, date, doublePrecision, index, integer, pgTable, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { timestamps } from "./helpers";

/** Singleton row (id = 1): restaurant info, ordering switches. */
export const settings = pgTable(
  "settings",
  {
    id: smallint("id").primaryKey().default(1),
    restaurantName: text("restaurant_name").notNull(),
    /** Main phone, shown to customers and used for "call the restaurant". */
    phone: text("phone").notNull(),
    conciergePhone: text("concierge_phone"),
    whatsapp: text("whatsapp"),
    address: text("address").notNull(),
    /** Restaurant map point (departure point of the courier route). */
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    /** Subtotal (DA) from which delivery is free. */
    freeDeliveryThreshold: integer("free_delivery_threshold").notNull().default(3000),
    /** Flat delivery fee in DA, whatever the address. */
    deliveryFee: integer("delivery_fee").notNull().default(600),
    /** Announced delivery window, in minutes. */
    deliveryEtaMin: integer("delivery_eta_min").notNull().default(30),
    deliveryEtaMax: integer("delivery_eta_max").notNull().default(45),
    orderingPaused: boolean("ordering_paused").notNull().default(false),
    pauseMessage: text("pause_message"),
    orderingOverride: text("ordering_override").$type<"open" | "closed" | null>(),
    orderingOverrideUntil: timestamp("ordering_override_until", { withTimezone: true }),
    /** Off: no orders on Friday and Saturday, whatever the weekly hours say. */
    weekendOrdering: boolean("weekend_ordering").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    check("settings_singleton_check", sql`${t.id} = 1`),
    check("settings_threshold_check", sql`${t.freeDeliveryThreshold} >= 0`),
    check("settings_delivery_fee_check", sql`${t.deliveryFee} >= 0`),
    check("settings_delivery_eta_check", sql`${t.deliveryEtaMin} > 0 and ${t.deliveryEtaMax} >= ${t.deliveryEtaMin}`),
    check("settings_ordering_override_check", sql`${t.orderingOverride} in ('open', 'closed') or ${t.orderingOverride} is null`),
  ],
);

/**
 * Weekly opening hours in Algiers time. Several ranges per weekday are allowed.
 * `weekday`: 0 = Sunday … 6 = Saturday (JS `getUTCDay()` convention). `opens` / `closes`: "HH:MM".
 * A range with `closes <= opens` runs past midnight (e.g. 18:00 → 01:00 belongs to its start day).
 */
export const openingHours = pgTable(
  "opening_hours",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    weekday: smallint("weekday").notNull(),
    opens: text("opens").notNull(),
    closes: text("closes").notNull(),
    ...timestamps(),
  },
  (t) => [
    check("opening_hours_weekday_check", sql`${t.weekday} between 0 and 6`),
    check("opening_hours_opens_check", sql`${t.opens} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
    check("opening_hours_closes_check", sql`${t.closes} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
    index("opening_hours_weekday_idx").on(t.weekday),
  ],
);

/** Exceptional full-day closures (holidays, private event). */
export const closures = pgTable(
  "closures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Algiers calendar date (YYYY-MM-DD); one closure per date. */
    date: date("date", { mode: "string" }).notNull().unique(),
    reason: text("reason").notNull().default(""),
    ...timestamps(),
  },
);
