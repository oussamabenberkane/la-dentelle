import "server-only";
import { and, asc, eq, gt, inArray } from "drizzle-orm";
import { orderLines, orders, promoCodes, staffMembers } from "@/db/schema";
import { ACTIVE_STATUSES } from "@/lib/contracts/order-status";
import type { BoardOrderDTO, OrderBoardDTO } from "@/lib/contracts/orders";
import type { StaffViewer } from "../auth/dal";
import { getDb } from "../db";

/**
 * Live board for polling (`GET /api/admin/feed`). Staff with `orders:read` see every active order; a
 * courier (`deliveries:own` only) sees only the orders assigned to them and never gets `newPendingIds`
 * (the alert is for the kitchen/manager).
 *
 * Cursor: send back the previous response's `serverTime` as `since`. `serverTime` is taken BEFORE the
 * queries and `since` is widened by a small overlap, so a clock skew between the app and the database
 * can only repeat an id, never lose one: clients must treat `newPendingIds` as a set.
 */

const CURSOR_OVERLAP_MS = 10_000;

export async function getOrderBoard(staff: StaffViewer, since: number | undefined): Promise<OrderBoardDTO> {
  const serverTime = Date.now();
  const db = getDb();
  const seesAll = staff.staff.permissions.includes("orders:read");
  const active = [...ACTIVE_STATUSES];

  const rows = await db
    .select({ o: orders, courierName: staffMembers.displayName, promo: promoCodes.code })
    .from(orders)
    .leftJoin(staffMembers, eq(orders.courierStaffId, staffMembers.id))
    .leftJoin(promoCodes, eq(orders.promoCodeId, promoCodes.id))
    .where(seesAll ? inArray(orders.status, active) : and(inArray(orders.status, active), eq(orders.courierStaffId, staff.staff.id)))
    .orderBy(asc(orders.createdAt));

  const lines = rows.length
    ? await db
        .select()
        .from(orderLines)
        .where(
          inArray(
            orderLines.orderId,
            rows.map((r) => r.o.id),
          ),
        )
        .orderBy(asc(orderLines.position))
    : [];
  const byOrder = new Map<string, typeof lines>();
  for (const l of lines) byOrder.set(l.orderId, [...(byOrder.get(l.orderId) ?? []), l]);

  const boardOrders: BoardOrderDTO[] = rows.map(({ o, courierName, promo }) => {
    const ls = byOrder.get(o.id) ?? [];
    return {
      id: o.id,
      status: o.status,
      createdAt: o.createdAt.getTime(),
      etaAt: o.etaAt?.getTime() ?? null,
      customerName: o.contactName,
      phone: o.contactPhone,
      hasAccount: o.userId !== null,
      zoneName: o.communeName,
      street: o.street,
      building: o.building,
      instructions: o.instructions,
      lines: ls.map((l) => ({ name: l.name, quantity: l.quantity, ...(l.note ? { note: l.note } : {}) })),
      itemCount: ls.reduce((n, l) => n + l.quantity, 0),
      total: o.total,
      changePreference: o.changePreference,
      promoCode: promo,
      courier: o.courierStaffId && courierName ? { id: o.courierStaffId, displayName: courierName } : null,
    };
  });

  let newPendingIds: string[] = [];
  if (seesAll && since !== undefined) {
    const fresh = await db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.status, "en_attente"), gt(orders.createdAt, new Date(Math.max(0, since - CURSOR_OVERLAP_MS)))))
      .orderBy(asc(orders.createdAt));
    newPendingIds = fresh.map((r) => r.id);
  }
  return { serverTime, orders: boardOrders, newPendingIds };
}
