import "server-only";
import { asc, count, isNotNull, sql } from "drizzle-orm";
import { orders, staffMembers } from "@/db/schema";
import type { StaffMemberDTO } from "@/lib/contracts/staff";
import { requireStaff } from "../auth/dal";
import { getDb } from "../db";

type StaffRow = typeof staffMembers.$inferSelect;
type Workload = Pick<StaffMemberDTO, "activeOrders" | "delivered30d" | "lastDeliveredAt" | "invitedByName">;

const NO_WORKLOAD: Workload = { activeOrders: 0, delivered30d: 0, lastDeliveredAt: null, invitedByName: null };

/** `extra` carries what needs other tables; actions that return a single row leave it out. */
export function toStaffDTO(row: StaffRow, extra: Partial<Workload> = {}): StaffMemberDTO {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    active: row.active,
    displayName: row.displayName,
    phone: row.phone,
    vehicle: row.vehicle,
    linked: row.userId !== null,
    invitedBy: row.invitedBy,
    createdAt: row.createdAt.getTime(),
    ...NO_WORKLOAD,
    ...extra,
  };
}

/** The whole allowlist (`staff:manage`): active first, then by role and name. Throws `AuthError`. */
export async function listStaff(): Promise<StaffMemberDTO[]> {
  await requireStaff("staff:manage");
  const db = getDb();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [rows, work] = await Promise.all([
    db
      .select()
      .from(staffMembers)
      .orderBy(
        sql`${staffMembers.active} desc`,
        sql`array_position(array['admin','courier'], ${staffMembers.role}::text)`,
        asc(staffMembers.displayName),
      ),
    db
      .select({
        id: orders.courierStaffId,
        n: count(),
        active: sql<number>`count(*) filter (where ${orders.status} in ('confirmee','preparation','prete','en_route'))`.mapWith(Number),
        delivered30d: sql<number>`count(*) filter (where ${orders.status} = 'livree' and ${orders.deliveredAt} >= ${since}::timestamptz)`.mapWith(Number),
        lastDeliveredAt: sql<Date | string | null>`max(${orders.deliveredAt}) filter (where ${orders.status} = 'livree')`,
      })
      .from(orders)
      .where(isNotNull(orders.courierStaffId))
      .groupBy(orders.courierStaffId),
  ]);
  const byCourier = new Map(work.map((w) => [w.id, w]));
  const names = new Map(rows.map((r) => [r.id, r.displayName]));
  return rows.map((r) => {
    const w = byCourier.get(r.id);
    return toStaffDTO(r, {
      activeOrders: w?.active ?? 0,
      delivered30d: w?.delivered30d ?? 0,
      lastDeliveredAt: w?.lastDeliveredAt ? new Date(w.lastDeliveredAt).getTime() : null,
      invitedByName: r.invitedBy ? (names.get(r.invitedBy) ?? null) : null,
    });
  });
}
