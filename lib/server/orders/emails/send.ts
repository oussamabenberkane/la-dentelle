import "server-only";
import { asc, eq } from "drizzle-orm";
import { orderLines, orders, settings } from "@/db/schema";
import { getDb } from "../../db";
import { env } from "../../env";
import { sendEmail } from "../../email/client";
import { trackingPathFor, deriveGuestToken } from "../tokens";
import { buildOrderEmail, type OrderEmailKind } from "./templates";

/**
 * Loads the order fresh and sends one transactional email. Never throws (a failed email must not
 * fail an order): call it from `after()`. Does nothing when the order has no email address.
 */
export async function sendOrderEmail(orderId: string, kind: OrderEmailKind): Promise<void> {
  try {
    const db = getDb();
    const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!o || !o.email) return;
    const [lines, [s]] = await Promise.all([
      db.select().from(orderLines).where(eq(orderLines.orderId, orderId)).orderBy(asc(orderLines.position)),
      db.select({ phone: settings.phone }).from(settings).limit(1),
    ]);
    // Guests: tokenized link while the guest link is still active (not claimed).
    const guestToken = o.userId === null && o.guestTokenHash ? deriveGuestToken(o.id) : null;
    const trackingUrl = `${env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}${trackingPathFor(o.id, guestToken)}`;
    const content = buildOrderEmail(kind, {
      id: o.id,
      contactName: o.contactName,
      phone: o.contactPhone,
      lines: lines.map((l) => ({ name: l.name, quantity: l.quantity, unitPrice: l.unitPrice, note: l.note })),
      subtotal: o.subtotal,
      deliveryFee: o.deliveryFee,
      discount: o.discount,
      total: o.total,
      promoCode: null,
      changePreference: o.changePreference,
      communeName: o.communeName,
      street: o.street,
      building: o.building,
      etaAt: o.etaAt ? o.etaAt.getTime() : null,
      refusalReason: o.refusalReason,
      cancelReason: o.cancelReason,
      trackingUrl,
      restaurantPhone: s?.phone ?? null,
    });
    await sendEmail({ to: o.email, subject: content.subject, html: content.html, text: content.text });
  } catch (err) {
    console.error(`[orders] email "${kind}" failed:`, err instanceof Error ? err.message : "unknown");
  }
}
