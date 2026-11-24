import { inArray } from "drizzle-orm";
import { courierPositions, orderEvents, orderLines, orders } from "../schema";
import type { SeedTx } from "./client";
import { PRODUCTS } from "./data/products";
import { FREE_DELIVERY_THRESHOLD } from "./data/settings";
import { SEED_ORDERS, type SeedOrder, type SeedStatus } from "./data/orders";
import { DELIVERY_ZONES, RESTAURANT_POINT } from "./data/delivery";
import { hashGuestToken, MIN, pointAlong, seedUuid } from "./util";

const PATH: SeedStatus[] = ["en_attente", "confirmee", "preparation", "prete", "en_route", "livree"];

export const guestToken = (orderId: string) => `dev-guest-token-${orderId}`;

export interface OrderSeedContext {
  now: number;
  /** Staff ids by dev key; empty in production (events then use the `system` actor). */
  staff: Partial<Record<"manager" | "kitchen" | "courier", string>>;
  amineId: string;
  /** Needed to hash guest tokens; guest orders get no token (and a warning) without it. */
  guestSecret: string | undefined;
  resetOrders: boolean;
}

export async function seedOrders(tx: SeedTx, ctx: OrderSeedContext) {
  const ids = SEED_ORDERS.map((o) => o.id);
  if (ctx.resetOrders) {
    // Cascades to lines, events, positions and redemptions.
    await tx.delete(orders).where(inArray(orders.id, ids));
  }

  const bySlug = new Map(PRODUCTS.map((p) => [p.slug, p]));
  const zones = new Map<string, (typeof DELIVERY_ZONES)[number]>(DELIVERY_ZONES.map((z) => [z.id, z]));
  let created = 0;
  const guestLinks: string[] = [];

  for (const o of SEED_ORDERS) {
    const zone = zones.get(o.address.zoneId);
    if (!zone) throw new Error(`Seed order ${o.id}: unknown zone ${o.address.zoneId}`);
    const lines = o.lines.map((l, i) => {
      const p = bySlug.get(l.slug);
      if (!p) throw new Error(`Seed order ${o.id}: unknown product ${l.slug}`);
      return { slug: p.slug, name: p.name, unitPrice: p.price, quantity: l.quantity, image: p.images[0] ?? null, position: i };
    });
    const subtotal = lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
    const deliveryFee = subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : 600;
    const createdAt = "at" in o.created ? o.created.at : ctx.now - o.created.minutesAgo * MIN;
    const at = (minutes: number | undefined) => (minutes === undefined ? null : new Date(createdAt + minutes * MIN));

    const isGuest = o.customer === null;
    let guestTokenHash: string | null = null;
    if (isGuest) {
      if (ctx.guestSecret) {
        guestTokenHash = hashGuestToken(guestToken(o.id), ctx.guestSecret);
        guestLinks.push(`/suivi?id=${o.id}&t=${guestToken(o.id)}`);
      }
    }

    const inserted = await tx
      .insert(orders)
      .values({
        id: o.id,
        userId: o.customer === "amine" ? ctx.amineId : null,
        guestTokenHash,
        status: o.status,
        contactName: o.contact.fullName,
        contactPhone: o.contact.phone,
        email: o.email,
        addressLabel: o.address.label,
        communeId: zone.id,
        communeName: zone.name,
        street: o.address.street,
        building: o.address.building,
        instructions: o.address.instructions,
        destLat: zone.lat,
        destLng: zone.lng,
        changePreference: o.changePreference,
        paymentMethod: "especes",
        subtotal,
        deliveryFee,
        discount: 0,
        total: subtotal + deliveryFee,
        handoverCode: o.handoverCode,
        etaAt: o.etaMinutes === undefined ? null : new Date(createdAt + o.etaMinutes * MIN),
        courierStaffId: o.courier ? (ctx.staff.courier ?? null) : null,
        confirmedAt: at(o.offsets.confirmee),
        preparationAt: at(o.offsets.preparation),
        readyAt: at(o.offsets.prete),
        pickedUpAt: at(o.offsets.en_route),
        deliveredAt: at(o.offsets.livree),
        createdAt: new Date(createdAt),
        updatedAt: new Date(createdAt + (Math.max(0, ...Object.values(o.offsets)) || 0) * MIN),
      })
      .onConflictDoNothing()
      .returning({ id: orders.id });

    // Children only for freshly inserted orders: re-runs add nothing (idempotent).
    if (inserted.length === 0) continue;
    created++;

    await tx.insert(orderLines).values(
      lines.map((l) => ({
        id: seedUuid(`line:${o.id}:${l.position}`),
        orderId: o.id,
        productSlug: l.slug,
        name: l.name,
        unitPrice: l.unitPrice,
        quantity: l.quantity,
        image: l.image,
        position: l.position,
      })),
    );

    await tx.insert(orderEvents).values(eventsFor(o, createdAt, ctx));

    if (o.id === "LD-84920") {
      const positions = positionsFor(o, ctx);
      if (positions.length > 0) await tx.insert(courierPositions).values(positions);
    }
  }

  return { created, guestLinks };
}

function eventsFor(o: SeedOrder, createdAt: number, ctx: OrderSeedContext) {
  const reached = PATH.slice(0, PATH.indexOf(o.status) + 1);
  const actorFor = (status: SeedStatus) => {
    if (status === "en_attente") {
      return o.customer === "amine"
        ? { actorKind: "customer" as const, actorUserId: ctx.amineId, actorStaffId: null }
        : { actorKind: "guest" as const, actorUserId: null, actorStaffId: null };
    }
    const key = status === "confirmee" ? "manager" : status === "preparation" || status === "prete" ? "kitchen" : "courier";
    const staffId = ctx.staff[key];
    return staffId
      ? { actorKind: "staff" as const, actorUserId: null, actorStaffId: staffId }
      : { actorKind: "system" as const, actorUserId: null, actorStaffId: null };
  };
  return reached.map((status, i) => {
    const minutes = status === "en_attente" ? 0 : (o.offsets[status] ?? 0);
    return {
      id: seedUuid(`event:${o.id}:${status}`),
      orderId: o.id,
      fromStatus: i === 0 ? null : reached[i - 1],
      toStatus: status,
      ...actorFor(status),
      reason: null,
      at: new Date(createdAt + minutes * MIN),
    };
  });
}

/** A few GPS points along atelier → bend → destination, 10 s apart, the last one 10 s ago. */
function positionsFor(o: SeedOrder, ctx: OrderSeedContext) {
  const zone = DELIVERY_ZONES.find((z) => z.id === o.address.zoneId)!;
  const a = RESTAURANT_POINT;
  const bend = { lat: a.lat + (zone.lat - a.lat) * 0.25, lng: a.lng + (zone.lng - a.lng) * 0.7 };
  const route = [a, bend, { lat: zone.lat, lng: zone.lng }];
  const progress = [0.12, 0.2, 0.28, 0.36, 0.44, 0.52];
  const courier = ctx.staff.courier;
  if (!courier) return [];
  return progress.map((t, i) => {
    const p = pointAlong(route, t);
    return {
      orderId: o.id,
      courierStaffId: courier,
      lat: p.lat,
      lng: p.lng,
      accuracy: 12,
      recordedAt: new Date(ctx.now - 10_000 - (progress.length - 1 - i) * 10_000),
    };
  });
}
