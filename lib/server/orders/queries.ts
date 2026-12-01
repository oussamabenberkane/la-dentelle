import "server-only";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { orderLines, orders, promoCodes, staffMembers } from "@/db/schema";
import { isGuestLinkExpired, isTerminalStatus } from "@/lib/contracts/order-status";
import type { OrderDTO, OrderSummaryDTO } from "@/lib/contracts/orders";
import { orderIdSchema } from "@/lib/contracts/primitives";
import { requireCustomer } from "../auth/dal";
import { getDb } from "../db";
import { buildSteps, courierFirstName } from "./steps";
import { verifyGuestToken } from "./tokens";
import { optionalCustomer } from "./viewer";

/**
 * Customer order reads (RSC, uncached: personal data). Access is decided here from the session or the
 * guest token, never from the id alone: anybody else gets `null`.
 */

type OrderRow = typeof orders.$inferSelect;

/** Resolves who may see the order: the signed-in owner (`account`), a valid guest token (`guest`), or nobody. */
export async function resolveOrderAccess(order: OrderRow, token?: string | null): Promise<"account" | "guest" | null> {
  const viewer = await optionalCustomer();
  if (viewer && order.userId === viewer.userId) return "account";
  if (order.userId === null && verifyGuestToken(token, order.guestTokenHash) && !isGuestLinkExpired(order)) return "guest";
  return null;
}

/**
 * True only when the caller holds the order's valid guest token AND the link has expired (CR-8).
 * Reveals nothing to someone without the token: they get the usual "not found".
 */
export function hasExpiredGuestLink(order: OrderRow, token?: string | null): boolean {
  return order.userId === null && verifyGuestToken(token, order.guestTokenHash) && isGuestLinkExpired(order);
}

/** Lookup used by pages and the tracking route to tell an expired link from an unknown one. */
export async function isGuestLinkExpiredFor(orderId: string, token?: string | null): Promise<boolean> {
  const id = orderIdSchema.safeParse(orderId);
  if (!id.success || !token) return false;
  const [order] = await getDb().select().from(orders).where(eq(orders.id, id.data)).limit(1);
  return !!order && hasExpiredGuestLink(order, token);
}

export async function getOrderForViewer(orderId: string, token?: string | null): Promise<OrderDTO | null> {
  const id = orderIdSchema.safeParse(orderId);
  if (!id.success) return null;
  const db = getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, id.data)).limit(1);
  if (!order) return null;
  const access = await resolveOrderAccess(order, token);
  if (!access) return null;

  const [lines, promo, courier] = await Promise.all([
    db.select().from(orderLines).where(eq(orderLines.orderId, order.id)).orderBy(asc(orderLines.position)),
    order.promoCodeId
      ? db.select({ code: promoCodes.code }).from(promoCodes).where(eq(promoCodes.id, order.promoCodeId)).limit(1)
      : Promise.resolve([]),
    access === "account" && order.courierStaffId
      ? db
          .select({ displayName: staffMembers.displayName, vehicle: staffMembers.vehicle })
          .from(staffMembers)
          .where(eq(staffMembers.id, order.courierStaffId))
          .limit(1)
      : Promise.resolve([]),
  ]);

  return {
    id: order.id,
    status: order.status,
    createdAt: order.createdAt.getTime(),
    etaAt: order.etaAt?.getTime() ?? null,
    lines: lines.map((l) => ({
      slug: l.productSlug,
      name: l.name,
      unitPrice: l.unitPrice,
      quantity: l.quantity,
      lineTotal: l.unitPrice * l.quantity,
      image: l.image,
      ...(l.note ? { note: l.note } : {}),
    })),
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    discount: order.discount,
    total: order.total,
    promoCode: promo[0]?.code ?? null,
    paymentMethod: order.paymentMethod,
    changePreference: order.changePreference,
    contact: { fullName: order.contactName, phone: order.contactPhone },
    email: order.email,
    address: {
      label: order.addressLabel,
      zoneId: order.communeId,
      zoneName: order.communeName,
      street: order.street,
      building: order.building,
      instructions: order.instructions,
    },
    access,
    // Owner decision 2026-11-25: guests see the code too (the tracking link is secret). Hidden once the order is over.
    handoverCode: isTerminalStatus(order.status) ? null : order.handoverCode,
    steps: buildSteps(order),
    refusalReason: order.refusalReason,
    cancelReason: order.cancelReason,
    courier: courier[0] ? { firstName: courierFirstName(courier[0].displayName), vehicle: courier[0].vehicle } : null,
  };
}

/** The signed-in customer's orders, newest first (last 100). Throws `AuthError` when signed out. */
export async function getMyOrders(): Promise<OrderSummaryDTO[]> {
  const viewer = await requireCustomer();
  const db = getDb();
  const rows = await db.select().from(orders).where(eq(orders.userId, viewer.userId)).orderBy(desc(orders.createdAt)).limit(100);
  if (rows.length === 0) return [];
  const lines = await db
    .select()
    .from(orderLines)
    .where(
      inArray(
        orderLines.orderId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(orderLines.position));
  const byOrder = new Map<string, typeof lines>();
  for (const l of lines) byOrder.set(l.orderId, [...(byOrder.get(l.orderId) ?? []), l]);
  return rows.map((r) => {
    const ls = byOrder.get(r.id) ?? [];
    return {
      id: r.id,
      status: r.status,
      createdAt: r.createdAt.getTime(),
      total: r.total,
      itemCount: ls.reduce((n, l) => n + l.quantity, 0),
      zoneName: r.communeName,
      preview: ls.slice(0, 3).map((l) => ({ name: l.name, image: l.image })),
    };
  });
}
