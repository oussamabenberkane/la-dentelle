import "server-only";
import { desc, eq } from "drizzle-orm";
import { courierPositions, orders, settings, staffMembers } from "@/db/schema";
import { isTerminalStatus } from "@/lib/contracts/order-status";
import type { TrackingDTO } from "@/lib/contracts/orders";
import { orderIdSchema } from "@/lib/contracts/primitives";
import { getDb } from "../db";
import { resolveOrderAccess } from "../orders/queries";
import { buildSteps, courierFirstName } from "../orders/steps";
import { getDrivingRoute } from "./driving-route";

/**
 * Live tracking snapshot, built at request time (never cached).
 * - Account owner: status, steps, ETA, restaurant + destination points, courier (first name, vehicle),
 *   the road route, the latest GPS position (only while `en_route`) and the handover code.
 * - Guest with a valid token: status, steps, ETA, points and the handover code (owner decision
 *   2026-11-25, the link is secret); `mapLocked: true`, never a courier, a position or a route.
 * - Anyone else: `null` (the route answers 404, same as an unknown id).
 */
export async function getTrackingForViewer(orderId: string, token?: string | null): Promise<TrackingDTO | null> {
  const id = orderIdSchema.safeParse(orderId);
  if (!id.success) return null;
  const db = getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, id.data)).limit(1);
  if (!order) return null;
  const access = await resolveOrderAccess(order, token);
  if (!access) return null;

  const isAccount = access === "account";
  const [[restaurant], courier, position] = await Promise.all([
    db.select({ name: settings.restaurantName, lat: settings.lat, lng: settings.lng }).from(settings).where(eq(settings.id, 1)).limit(1),
    isAccount && order.courierStaffId
      ? db
          .select({ displayName: staffMembers.displayName, vehicle: staffMembers.vehicle })
          .from(staffMembers)
          .where(eq(staffMembers.id, order.courierStaffId))
          .limit(1)
      : Promise.resolve([]),
    isAccount && order.status === "en_route"
      ? db
          .select({ lat: courierPositions.lat, lng: courierPositions.lng, recordedAt: courierPositions.recordedAt })
          .from(courierPositions)
          .where(eq(courierPositions.orderId, order.id))
          .orderBy(desc(courierPositions.recordedAt))
          .limit(1)
      : Promise.resolve([]),
  ]);

  const restaurantPoint = restaurant
    ? { lat: restaurant.lat, lng: restaurant.lng, label: restaurant.name }
    : { lat: order.destLat, lng: order.destLng, label: "La Dentelle" };
  // Only when a map is actually shown: account owner, order not refused or cancelled.
  const showsMap = isAccount && order.status !== "refusee" && order.status !== "annulee";
  const route = restaurant && showsMap ? await getDrivingRoute(restaurantPoint, { lat: order.destLat, lng: order.destLng }) : null;

  return {
    orderId: order.id,
    status: order.status,
    serverTime: Date.now(),
    steps: buildSteps(order),
    etaAt: order.etaAt?.getTime() ?? null,
    restaurant: restaurantPoint,
    destination: { lat: order.destLat, lng: order.destLng, label: order.area || "Livraison" },
    mapLocked: !isAccount,
    route,
    courier: courier[0] ? { firstName: courierFirstName(courier[0].displayName), vehicle: courier[0].vehicle } : null,
    position: position[0] ? { lat: position[0].lat, lng: position[0].lng, recordedAt: position[0].recordedAt.getTime() } : null,
    handoverCode: isTerminalStatus(order.status) ? null : order.handoverCode,
    refusalReason: order.refusalReason,
    cancelReason: order.cancelReason,
  };
}
