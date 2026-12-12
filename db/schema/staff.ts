import { sql } from "drizzle-orm";
import { boolean, check, index, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { staffRoleEnum } from "./enums";
import { timestamps } from "./helpers";

/**
 * Staff allowlist. Rights come only from this table (never from the Better Auth user): a Google
 * sign-in is staff only if its email matches an active row. `user_id` is filled at the first login.
 */
export const staffMembers = pgTable(
  "staff_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Always lowercase (enforced by a check constraint). */
    email: text("email").notNull().unique(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    role: staffRoleEnum("role").notNull(),
    active: boolean("active").notNull().default(true),
    displayName: text("display_name").notNull(),
    phone: text("phone"),
    /** Couriers: e.g. "Scooter Électrique #04". */
    vehicle: text("vehicle"),
    /** Couriers: on duty and ready to take runs (the courier flips it from their own screen). */
    available: boolean("available").notNull().default(true),
    invitedBy: uuid("invited_by").references((): AnyPgColumn => staffMembers.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [
    check("staff_members_email_lower_check", sql`${t.email} = lower(${t.email})`),
    uniqueIndex("staff_members_user_id_uq").on(t.userId).where(sql`${t.userId} is not null`),
    index("staff_members_role_active_idx").on(t.role, t.active),
    index("staff_members_invited_by_idx").on(t.invitedBy),
  ],
);
