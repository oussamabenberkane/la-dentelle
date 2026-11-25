import "server-only";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { customerAddresses, deliveryZones, favorites, orderEvents, orderLines, orders, products, user } from "@/db/schema";
import { getDb } from "../db";

/**
 * Everything we hold about one customer (GDPR-style access request), as plain JSON.
 * Deliberately excluded: password hash, tokens, the handover code of past orders, courier data.
 */
export async function buildAccountExport(userId: string) {
  const db = getDb();
  const [profile] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!profile) return null;

  const [addresses, favs, orderRows] = await Promise.all([
    db
      .select({
        label: customerAddresses.label,
        zone: deliveryZones.name,
        street: customerAddresses.street,
        building: customerAddresses.building,
        instructions: customerAddresses.instructions,
        isDefault: customerAddresses.isDefault,
        createdAt: customerAddresses.createdAt,
      })
      .from(customerAddresses)
      .innerJoin(deliveryZones, eq(customerAddresses.communeId, deliveryZones.id))
      .where(eq(customerAddresses.userId, userId))
      .orderBy(asc(customerAddresses.createdAt)),
    db
      .select({ slug: products.slug, name: products.name, addedAt: favorites.createdAt })
      .from(favorites)
      .innerJoin(products, eq(favorites.productId, products.id))
      .where(eq(favorites.userId, userId))
      .orderBy(desc(favorites.createdAt)),
    db.select().from(orders).where(eq(orders.userId, userId)).orderBy(desc(orders.createdAt)),
  ]);

  const ids = orderRows.map((o) => o.id);
  const [lines, events] = ids.length
    ? await Promise.all([
        db.select().from(orderLines).where(inArray(orderLines.orderId, ids)).orderBy(asc(orderLines.position)),
        db.select().from(orderEvents).where(inArray(orderEvents.orderId, ids)).orderBy(asc(orderEvents.at)),
      ])
    : [[], []];

  return {
    exportedAt: new Date().toISOString(),
    profile: {
      firstName: profile.firstName,
      lastName: profile.lastName,
      email: profile.email,
      phone: profile.phone,
      changePreference: profile.changePreference,
      consentAt: profile.consentAt?.toISOString() ?? null,
      memberSince: profile.createdAt.toISOString(),
    },
    addresses: addresses.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
    favorites: favs.map((f) => ({ slug: f.slug, name: f.name, addedAt: f.addedAt.toISOString() })),
    orders: orderRows.map((o) => ({
      id: o.id,
      status: o.status,
      placedAt: o.createdAt.toISOString(),
      deliveredAt: o.deliveredAt?.toISOString() ?? null,
      contactName: o.contactName,
      contactPhone: o.contactPhone,
      email: o.email,
      address: { label: o.addressLabel, zone: o.communeName, street: o.street, building: o.building, instructions: o.instructions },
      changePreference: o.changePreference,
      paymentMethod: o.paymentMethod,
      subtotal: o.subtotal,
      deliveryFee: o.deliveryFee,
      discount: o.discount,
      total: o.total,
      lines: lines
        .filter((l) => l.orderId === o.id)
        .map((l) => ({ name: l.name, quantity: l.quantity, unitPrice: l.unitPrice, note: l.note })),
      history: events
        .filter((e) => e.orderId === o.id)
        .map((e) => ({ from: e.fromStatus, to: e.toStatus, at: e.at.toISOString(), reason: e.reason })),
    })),
  };
}
