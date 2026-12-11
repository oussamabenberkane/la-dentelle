import { sql } from "drizzle-orm";
import { boolean, index, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { deliveryZones } from "./delivery";
import { addressIconEnum } from "./enums";
import { timestamps } from "./helpers";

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
    /** Zone: `restrict` on delete, so admins deactivate a zone instead of deleting it when in use. */
    communeId: text("commune_id")
      .notNull()
      .references(() => deliveryZones.id, { onDelete: "restrict" }),
    street: text("street").notNull(),
    building: text("building").notNull().default(""),
    instructions: text("instructions").notNull().default(""),
    icon: addressIconEnum("icon").notNull().default("home"),
    isDefault: boolean("is_default").notNull().default(false),
    ...timestamps(),
  },
  (t) => [
    index("customer_addresses_user_idx").on(t.userId),
    index("customer_addresses_commune_idx").on(t.communeId),
    uniqueIndex("customer_addresses_default_uq").on(t.userId).where(sql`${t.isDefault}`),
  ],
);
