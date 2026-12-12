import "server-only";
import { and, asc, desc, eq, gt, gte, inArray } from "drizzle-orm";
import { orderLines, orders, staffMembers } from "@/db/schema";
import { ACTIVE_STATUSES } from "@/lib/contracts/order-status";
import type { BoardOrderDTO, CourierTodayDTO, OrderBoardDTO } from "@/lib/contracts/orders";
import type { StaffViewer } from "../auth/dal";
import { getDb } from "../db";

/**
 * Live board for polling (`GET /api/admin/feed`). Staff with `orders:read` see every active order; a
 * courier (`deliveries:own` only) sees only the orders assigned to them and never gets `newPendingIds`
 * (the alert is for the admin).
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
    .select({ o: orders, courierName: staffMembers.displayName })
    .from(orders)
    .leftJoin(staffMembers, eq(orders.courierStaffId, staffMembers.id))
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

  const boardOrders: BoardOrderDTO[] = rows.map(({ o, courierName }) => {
    const ls = byOrder.get(o.id) ?? [];
    return {
      id: o.id,
      status: o.status,
      createdAt: o.createdAt.getTime(),
      etaAt: o.etaAt?.getTime() ?? null,
      customerName: o.contactName,
      phone: o.contactPhone,
      hasAccount: o.userId !== null,
      area: o.area,
      lat: o.destLat,
      lng: o.destLng,
      street: o.street,
      building: o.building,
      instructions: o.instructions,
      lines: ls.map((l) => ({ name: l.name, quantity: l.quantity, ...(l.note ? { note: l.note } : {}) })),
      itemCount: ls.reduce((n, l) => n + l.quantity, 0),
      total: o.total,
      changePreference: o.changePreference,
      courier: o.courierStaffId && courierName ? { id: o.courierStaffId, displayName: courierName } : null,
      deliveryIssue: o.deliveryIssue && o.deliveryIssueAt ? { reason: o.deliveryIssue, at: o.deliveryIssueAt.getTime() } : null,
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
  const courierToday = seesAll ? undefined : await getCourierToday(staff.staff.id, serverTime);
  return { serverTime, orders: boardOrders, newPendingIds, ...(courierToday ? { courierToday } : {}) };
}

const ALGIERS_OFFSET_MS = 3_600_000; // UTC+1, no DST
const DAY_MS = 86_400_000;
const RECENT_LIMIT = 8;

/** Deliveries finished by this courier since midnight in Algiers. */
async function getCourierToday(staffId: string, now: number): Promise<CourierTodayDTO> {
  const dayStart = Math.floor((now + ALGIERS_OFFSET_MS) / DAY_MS) * DAY_MS - ALGIERS_OFFSET_MS;
  const rows = await getDb()
    .select({ id: orders.id, area: orders.area, pickedUpAt: orders.pickedUpAt, deliveredAt: orders.deliveredAt })
    .from(orders)
    .where(and(eq(orders.courierStaffId, staffId), eq(orders.status, "livree"), gte(orders.deliveredAt, new Date(dayStart))))
    .orderBy(desc(orders.deliveredAt));
  const done = rows.flatMap((r) => (r.deliveredAt ? [{ ...r, deliveredAt: r.deliveredAt.getTime() }] : []));
  const minutes = (r: (typeof done)[number]) => (r.pickedUpAt ? Math.max(1, Math.round((r.deliveredAt - r.pickedUpAt.getTime()) / 60_000)) : null);
  const timed = done.map(minutes).filter((m): m is number => m !== null);
  return {
    delivered: done.length,
    avgMinutes: timed.length ? Math.round(timed.reduce((a, b) => a + b, 0) / timed.length) : null,
    recent: done.slice(0, RECENT_LIMIT).map((r) => ({ id: r.id, area: r.area, deliveredAt: r.deliveredAt, minutes: minutes(r) })),
  };
}

/** The courier's on-duty switch (read for the first paint of their screen). */
export async function getMyAvailability(staffId: string): Promise<boolean> {
  const [row] = await getDb().select({ available: staffMembers.available }).from(staffMembers).where(eq(staffMembers.id, staffId)).limit(1);
  return row?.available ?? true;
}
