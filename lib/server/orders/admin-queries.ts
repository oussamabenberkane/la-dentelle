import "server-only";
import { and, asc, count, eq, inArray } from "drizzle-orm";
import { orderEvents, orderLines, orders, staffMembers } from "@/db/schema";
import { type ChangePreference, type OrderStatus } from "@/lib/contracts/enums";
import type { OrderLineDTO } from "@/lib/contracts/orders";
import { orderIdSchema } from "@/lib/contracts/primitives";
import { requireStaff } from "../auth/dal";
import { getDb } from "../db";

/**
 * Back-office order reads for the history / detail screens and the courier picker. Additions to the
 * §3.5 surface (ADMIN_OPS_UI cannot own server code). The customer's handover code is NEVER part of
 * these DTOs: staff do not need it, and the courier must obtain it from the customer.
 */

export interface AdminOrderListItemDTO {
  id: string;
  status: OrderStatus;
  createdAt: number;
  customerName: string;
  phone: string;
  hasAccount: boolean;
  area: string;
  total: number;
  courier: { id: string; displayName: string } | null;
}

export interface AdminOrderDetailDTO extends AdminOrderListItemDTO {
  email: string | null;
  etaAt: number | null;
  lines: OrderLineDTO[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  changePreference: ChangePreference;
  address: { label: string | null; area: string; lat: number; lng: number; street: string; building: string; instructions: string };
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
    .select({ o: orders, courier: staffMembers.displayName })
    .from(orders)
    .leftJoin(staffMembers, eq(orders.courierStaffId, staffMembers.id))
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
    area: o.area,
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
    changePreference: o.changePreference,
    address: { label: o.addressLabel, area: o.area, lat: o.destLat, lng: o.destLng, street: o.street, building: o.building, instructions: o.instructions },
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
  /** On duty (the courier's own switch). */
  available: boolean;
  /** Orders currently assigned to them and not finished. */
  activeOrders: number;
}

/** Active staff who can deliver, for the "assign a courier" picker (`orders:assign`). */
export async function listAssignableCouriers(): Promise<AssignableCourierDTO[]> {
  await requireStaff("orders:assign");
  const db = getDb();
  const couriers = await db
    .select({ id: staffMembers.id, displayName: staffMembers.displayName, vehicle: staffMembers.vehicle, available: staffMembers.available })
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
