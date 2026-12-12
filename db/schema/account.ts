import { sql } from "drizzle-orm";
import { boolean, doublePrecision, index, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { addressIconEnum } from "./enums";
import { timestamps, tstz } from "./helpers";
import { staffMembers } from "./staff";

/**
 * Saved delivery addresses.
 * Default address: a boolean column here (not on `user`, so AUTH can regenerate `auth.ts` freely).
 * A partial unique index guarantees at most one default per customer; swap it in one transaction.
 */
export const customerAddresses = pgTable(
  "customer_addresses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    /** Neighbourhood / town of the map point, from geocoding (display only). */
    area: text("area").notNull().default(""),
    /** Delivery point picked on the map. Null on addresses saved before map pins: the customer re-pins. */
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    street: text("street").notNull(),
    building: text("building").notNull().default(""),
    instructions: text("instructions").notNull().default(""),
    icon: addressIconEnum("icon").notNull().default("home"),
    isDefault: boolean("is_default").notNull().default(false),
    ...timestamps(),
  },
  (t) => [
    index("customer_addresses_user_idx").on(t.userId),
    uniqueIndex("customer_addresses_default_uq").on(t.userId).where(sql`${t.isDefault}`),
  ],
);

/**
 * Private staff note about a customer (e.g. "allergic to nuts, leave at the door"). One row per
 * customer; an empty note deletes the row. Never shown to the customer. Written with `customers:write`.
 */
export const customerNotes = pgTable("customer_notes", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  updatedBy: uuid("updated_by").references(() => staffMembers.id, { onDelete: "set null" }),
  updatedAt: tstz("updated_at").notNull().defaultNow(),
});
