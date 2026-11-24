import { index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { tstz } from "./helpers";
import { staffMembers } from "./staff";

/** Append-only audit trail of admin mutations. Never store secrets or full personal data in `diff`. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Null for system actions; set null if the staff row is deleted (the log is kept). */
    actorStaffId: uuid("actor_staff_id").references(() => staffMembers.id, { onDelete: "set null" }),
    /** e.g. `product.update`, `order.accept`, `staff.invite`. */
    action: text("action").notNull(),
    /** e.g. `product`, `order`, `staff_member`. */
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    diff: jsonb("diff").$type<Record<string, unknown>>(),
    /** Salted hash of the caller's IP (never the raw address). */
    ipHash: text("ip_hash"),
    at: tstz("at").notNull().defaultNow(),
  },
  (t) => [
    index("audit_log_at_idx").on(t.at),
    index("audit_log_entity_idx").on(t.entity, t.entityId),
    index("audit_log_actor_at_idx").on(t.actorStaffId, t.at),
  ],
);
