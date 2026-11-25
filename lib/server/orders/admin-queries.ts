import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, or, type SQL } from "drizzle-orm";
import { z } from "zod";
import { orderEvents, orderLines, orders, promoCodes, staffMembers } from "@/db/schema";
import { ORDER_STATUSES, type ChangePreference, type OrderStatus } from "@/lib/contracts/enums";
import type { OrderLineDTO } from "@/lib/contracts/orders";
import { orderIdSchema } from "@/lib/contracts/primitives";
import { requireStaff } from "../auth/dal";
import { getDb } from "../db";

/**
 * Back-office order reads for the history / detail screens and the courier picker. Additions to the
 * §3.5 surface (ADMIN_OPS_UI cannot own server code). The customer's handover code is NEVER part of
 * these DTOs: staff do not need it, and the courier must obtain it from the customer.
 */

export const AdminOrderListQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  /** Matches the order id, the customer's name or phone digits. */
  q: z.string().trim().max(80).optional(),
  page: z.number().int().min(1).max(10_000).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
});
export type AdminOrderListQuery = z.input<typeof AdminOrderListQuerySchema>;

export interface AdminOrderListItemDTO {
  id: string;
  status: OrderStatus;
  createdAt: number;
  customerName: string;
  phone: string;
  hasAccount: boolean;
  zoneName: string;
  total: number;
  courier: { id: string; displayName: string } | null;
}

export interface AdminOrderListDTO {
  orders: AdminOrderListItemDTO[];
  total: number;
  page: number;
  pageSize: number;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

export async function listOrdersAdmin(query: AdminOrderListQuery = {}): Promise<AdminOrderListDTO> {
  await requireStaff("orders:read");
  const q = AdminOrderListQuerySchema.parse(query);
  const conds: SQL[] = [];
  if (q.status) conds.push(eq(orders.status, q.status));
  if (q.q) {
    const like = `%${escapeLike(q.q)}%`;
    const digits = q.q.replace(/\D/g, "");
    const clauses: SQL[] = [ilike(orders.id, like), ilike(orders.contactName, like)];
    if (digits.length >= 3) clauses.push(ilike(orders.contactPhone, `%${digits.replace(/^0/, "")}%`));
    conds.push(or(...clauses) as SQL);
  }
  const where = conds.length ? and(...conds) : undefined;
  const db = getDb();
  const [rows, [totalRow]] = await Promise.all([
    db
      .select({ o: orders, courier: staffMembers.displayName })
      .from(orders)
      .leftJoin(staffMembers, eq(orders.courierStaffId, staffMembers.id))
      .where(where)
      .orderBy(desc(orders.createdAt))
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize),
    db.select({ n: count() }).from(orders).where(where),
  ]);
  return {
    orders: rows.map(({ o, courier }) => ({
      id: o.id,
      status: o.status,
      createdAt: o.createdAt.getTime(),
      customerName: o.contactName,
      phone: o.contactPhone,
      hasAccount: o.userId !== null,
      zoneName: o.communeName,
      total: o.total,
      courier: o.courierStaffId && courier ? { id: o.courierStaffId, displayName: courier } : null,
    })),
    total: totalRow?.n ?? 0,
    page: q.page,
    pageSize: q.pageSize,
  };
}

export interface AdminOrderDetailDTO extends AdminOrderListItemDTO {
  email: string | null;
  etaAt: number | null;
  lines: OrderLineDTO[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  promoCode: string | null;
  changePreference: ChangePreference;
  address: { label: string | null; zoneName: string; street: string; building: string; instructions: string };
  refusalReason: string | null;
  cancelReason: string | null;
  events: { fromStatus: OrderStatus | null; toStatus: OrderStatus; actor: string; reason: string | null; at: number }[];
}

export async function getOrderAdmin(orderId: string): Promise<AdminOrderDetailDTO | null> {
  await requireStaff("orders:read");
  const id = orderIdSchema.safeParse(orderId);
  if (!id.success) return null;
  const db = getDb();
  const [row] = await db
    .select({ o: orders, courier: staffMembers.displayName, promo: promoCodes.code })
    .from(orders)
    .leftJoin(staffMembers, eq(orders.courierStaffId, staffMembers.id))
    .leftJoin(promoCodes, eq(orders.promoCodeId, promoCodes.id))
    .where(eq(orders.id, id.data))
    .limit(1);
  if (!row) return null;
  const { o } = row;
  const [lines, events] = await Promise.all([
    db.select().from(orderLines).where(eq(orderLines.orderId, o.id)).orderBy(asc(orderLines.position)),
    db
      .select({ e: orderEvents, staffName: staffMembers.displayName })
      .from(orderEvents)
      .leftJoin(staffMembers, eq(orderEvents.actorStaffId, staffMembers.id))
      .where(eq(orderEvents.orderId, o.id))
      .orderBy(asc(orderEvents.at)),
  ]);
  return {
    id: o.id,
    status: o.status,
    createdAt: o.createdAt.getTime(),
    customerName: o.contactName,
    phone: o.contactPhone,
    hasAccount: o.userId !== null,
    zoneName: o.communeName,
    total: o.total,
    courier: o.courierStaffId && row.courier ? { id: o.courierStaffId, displayName: row.courier } : null,
    email: o.email,
    etaAt: o.etaAt?.getTime() ?? null,
    lines: lines.map((l) => ({
      slug: l.productSlug,
      name: l.name,
      unitPrice: l.unitPrice,
      quantity: l.quantity,
      lineTotal: l.unitPrice * l.quantity,
      image: l.image,
      ...(l.note ? { note: l.note } : {}),
    })),
    subtotal: o.subtotal,
    deliveryFee: o.deliveryFee,
    discount: o.discount,
    promoCode: row.promo,
    changePreference: o.changePreference,
    address: { label: o.addressLabel, zoneName: o.communeName, street: o.street, building: o.building, instructions: o.instructions },
    refusalReason: o.refusalReason,
    cancelReason: o.cancelReason,
    events: events.map(({ e, staffName }) => ({
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      actor: e.actorKind === "staff" ? (staffName ?? "Équipe") : e.actorKind === "customer" ? "Client" : e.actorKind === "guest" ? "Invité" : "Système",
      reason: e.reason,
      at: e.at.getTime(),
    })),
  };
}

export interface AssignableCourierDTO {
  id: string;
  displayName: string;
  vehicle: string | null;
  /** Orders currently assigned to them and not finished. */
  activeOrders: number;
}

/** Active staff who can deliver, for the "assign a courier" picker (`orders:assign`). */
export async function listAssignableCouriers(): Promise<AssignableCourierDTO[]> {
  await requireStaff("orders:assign");
  const db = getDb();
  const couriers = await db
    .select({ id: staffMembers.id, displayName: staffMembers.displayName, vehicle: staffMembers.vehicle })
    .from(staffMembers)
    .where(and(eq(staffMembers.active, true), eq(staffMembers.role, "courier")))
    .orderBy(asc(staffMembers.displayName));
  if (couriers.length === 0) return [];
  const busy = await db
    .select({ id: orders.courierStaffId, n: count() })
    .from(orders)
    .where(
      and(
        inArray(
          orders.courierStaffId,
          couriers.map((c) => c.id),
        ),
        inArray(orders.status, ["confirmee", "preparation", "prete", "en_route"]),
      ),
    )
    .groupBy(orders.courierStaffId);
  const n = new Map(busy.map((b) => [b.id, b.n]));
  return couriers.map((c) => ({ ...c, activeOrders: n.get(c.id) ?? 0 }));
}
