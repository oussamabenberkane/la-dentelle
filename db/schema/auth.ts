/**
 * STUB for AUTH (wave 2): handed over to the AUTH agent, who may regenerate or extend it.
 *
 * Better Auth core tables (user, session, account, verification), matching the installed
 * `@better-auth/core` 1.7.28 table definitions (`dist/db/get-tables.mjs`). Property names are the
 * Better Auth field names (the Drizzle adapter maps by property); SQL columns are snake_case.
 * Ids are text (Better Auth generates random strings by default).
 *
 * Customer fields on `user` (declare them in `user.additionalFields` of the Better Auth config):
 * firstName, lastName, phone, changePreference, consentAt, deletedAt.
 *
 * Uniqueness of `phone`: partial unique index (only when set), because social sign-ups have no phone.
 */
import { sql } from "drizzle-orm";
import { boolean, index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { changePreferenceEnum } from "./enums";
import { timestamps, tstz } from "./helpers";

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    ...timestamps(),
    // ---- customer fields (La Dentelle) ----
    firstName: text("first_name"),
    lastName: text("last_name"),
    /** 9 national digits (e.g. "550489211"); null for social sign-ups until the first checkout. */
    phone: text("phone"),
    changePreference: changePreferenceEnum("change_preference").notNull().default("exact"),
    /** When the customer accepted the privacy terms at sign-up. */
    consentAt: tstz("consent_at"),
    /** Soft delete marker for account deletion (orders are anonymised and kept for accounting). */
    deletedAt: tstz("deleted_at"),
  },
  (t) => [uniqueIndex("user_phone_uq").on(t.phone).where(sql`${t.phone} is not null`)],
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: tstz("expires_at").notNull(),
    token: text("token").notNull().unique(),
    ...timestamps(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: tstz("access_token_expires_at"),
    refreshTokenExpiresAt: tstz("refresh_token_expires_at"),
    scope: text("scope"),
    /** scrypt hash from Better Auth, only for `providerId = "credential"`. */
    password: text("password"),
    ...timestamps(),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: tstz("expires_at").notNull(),
    ...timestamps(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);
