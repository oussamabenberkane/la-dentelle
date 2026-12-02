import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { promoKindEnum } from "./enums";
import { timestamps, tstz } from "./helpers";
import { orders } from "./orders";

export const promoCodes = pgTable(
  "promo_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Always uppercase (enforced by a check constraint). */
    code: text("code").notNull().unique(),
    kind: promoKindEnum("kind").notNull(),
    /** percent: 1–100 · fixed: DA off · free_delivery: ignored (0). */
    value: integer("value").notNull().default(0),
    minSubtotal: integer("min_subtotal").notNull().default(0),
    startsAt: tstz("starts_at"),
    endsAt: tstz("ends_at"),
    /** Global cap on redemptions; null = unlimited. */
    maxRedemptions: integer("max_redemptions"),
    /** Cap per customer; null = unlimited. */
    perCustomerLimit: integer("per_customer_limit"),
    active: boolean("active").notNull().default(true),
    /** Personal code (welcome code): only this customer can use it. */
    ownerUserId: text("owner_user_id").references(() => user.id, { onDelete: "cascade" }),
    isWelcome: boolean("is_welcome").notNull().default(false),
    /** Showcase: the code is announced on the storefront (home banner + checkout chip). Display only. */
    showcaseActive: boolean("showcase_active").notNull().default(false),
    /** Showcase window (null = open on that side). The code's own validity still applies. */
    showcaseStartsAt: tstz("showcase_starts_at"),
    showcaseEndsAt: tstz("showcase_ends_at"),
    /** Customer-facing headline (<= 80 chars); null = generated from the code (describePromo). */
    showcaseTitle: text("showcase_title"),
    /** Optional one-line message under the headline (<= 160 chars). */
    showcaseMessage: text("showcase_message"),
    ...timestamps(),
  },
  (t) => [
    check("promo_codes_code_upper_check", sql`${t.code} = upper(${t.code})`),
    check("promo_codes_value_check", sql`${t.value} >= 0 and (${t.kind} <> 'percent' or ${t.value} <= 100)`),
    check("promo_codes_min_check", sql`${t.minSubtotal} >= 0`),
    index("promo_codes_owner_idx").on(t.ownerUserId),
    // At most one welcome code per customer.
    uniqueIndex("promo_codes_welcome_owner_uq").on(t.ownerUserId).where(sql`${t.isWelcome}`),
  ],
);

export const promoRedemptions = pgTable(
  "promo_redemptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    promoCodeId: uuid("promo_code_id")
      .notNull()
      .references(() => promoCodes.id, { onDelete: "cascade" }),
    /** Null once the customer deleted their account (the redemption stays for accounting). */
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    /** Discount applied, in DA. */
    discount: integer("discount").notNull(),
    redeemedAt: tstz("redeemed_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("promo_redemptions_order_uq").on(t.orderId),
    index("promo_redemptions_promo_user_idx").on(t.promoCodeId, t.userId),
    index("promo_redemptions_user_idx").on(t.userId),
  ],
);
