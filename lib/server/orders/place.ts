import "server-only";
import { and, count, eq } from "drizzle-orm";
import { customerAddresses, orderEvents, orderLines, orders } from "@/db/schema";
import type { PlaceOrderInputSchema } from "@/lib/contracts/orders";
import { fail, ok, type ActionResult } from "@/lib/contracts/result";
import type { CustomerViewer } from "../auth/dal";
import { getDb } from "../db";
import { loadPricingProducts } from "./data";
import { computeOrderingStatus, readOrderingContext, todayKeyOf } from "./ordering";
import { priceCart } from "./pricing";
import { deriveGuestToken, generateHandoverCode, generateOrderId, hashGuestToken, trackingPathFor } from "./tokens";

type ParsedPlaceOrder = ReturnType<typeof PlaceOrderInputSchema.parse>;

export interface PlacedOrder {
  orderId: string;
  trackingPath: string;
  /** Present when the order has an email (account or optional guest email): a received-email is due. */
  emailTo: string | null;
}

/** Thrown inside the transaction to roll it back with a ready-made failure. */
class Abort extends Error {
  constructor(readonly result: ReturnType<typeof fail>) {
    super(result.message);
  }
}

const MAX_ADDRESSES = 10;

/**
 * The money path. ONE transaction: re-read everything fresh (hours/pause, products, delivery fee, threshold),
 * price, insert order + lines + first event. Nothing the client sent about
 * prices, fees or totals is used. Authorization-ish inputs (rate limit, viewer) are
 * handled by the action before calling this.
 */
export async function placeOrderCore(input: ParsedPlaceOrder, viewer: CustomerViewer | null, now: number): Promise<ActionResult<PlacedOrder>> {
  try {
    return await getDb().transaction(async (tx) => {
      // 1. Open and not paused (same snapshot as the prices).
      const ctx = await readOrderingContext(tx);
      const ordering = computeOrderingStatus(ctx, now);
      if (ordering.state !== "open" || !ctx) {
        throw new Abort(fail("CLOSED", ordering.message ?? "Le restaurant n'accepte pas de commande pour le moment."));
      }

      // 2. Products, fresh.
      const slugs = [...new Set(input.lines.map((l) => l.slug))];
      const products = await loadPricingProducts(tx, slugs);
      const base = {
        lines: input.lines,
        products,
        todayKey: todayKeyOf(now),
        deliveryFee: ctx.deliveryFee,
        freeDeliveryThreshold: ctx.freeDeliveryThreshold,
      };
      const priced = priceCart(base);
      // Duplicate lines merged past the per-dish maximum: refuse instead of silently charging less.
      if (priced.warnings.length > 0) {
        throw new Abort(fail("VALIDATION", priced.warnings[0] ?? "Quantité trop élevée pour un plat."));
      }
      if (priced.unavailable.length > 0) {
        const names = priced.unavailable.map((u) => `« ${u.name} »`).join(", ");
        const fieldErrors = Object.fromEntries(
          priced.unavailable.map((u) => [
            `lines.${u.slug}`,
            u.status === "sold_out_today" ? "Épuisé pour aujourd'hui." : "Ce plat n'est plus disponible.",
          ]),
        );
        throw new Abort(
          fail(
            "UNAVAILABLE",
            priced.unavailable.length === 1
              ? `${names} n'est plus disponible. Retirez-le de votre panier pour continuer.`
              : `Ces plats ne sont plus disponibles : ${names}. Retirez-les de votre panier pour continuer.`,
            fieldErrors,
          ),
        );
      }

      // 3. The order (id collisions are retried without aborting the transaction).
      const email = viewer ? viewer.email : (input.email ?? null);
      const handoverCode = generateHandoverCode();
      let orderId = "";
      let guestToken: string | null = null;
      for (let attempt = 0; attempt < 8 && !orderId; attempt++) {
        const candidate = generateOrderId();
        const token = viewer ? null : deriveGuestToken(candidate);
        const inserted = await tx
          .insert(orders)
          .values({
            id: candidate,
            userId: viewer?.userId ?? null,
            guestTokenHash: token ? hashGuestToken(token) : null,
            status: "en_attente",
            contactName: input.contact.fullName,
            contactPhone: input.contact.phone,
            email,
            addressLabel: input.address.label,
            area: input.address.area,
            street: input.address.street,
            building: input.address.building,
            instructions: input.address.instructions,
            destLat: input.address.lat,
            destLng: input.address.lng,
            changePreference: input.changePreference,
            paymentMethod: "especes",
            subtotal: priced.subtotal,
            deliveryFee: priced.deliveryFee,
            total: priced.total,
            handoverCode,
          })
          .onConflictDoNothing()
          .returning({ id: orders.id });
        if (inserted[0]) {
          orderId = inserted[0].id;
          guestToken = token;
        }
      }
      if (!orderId) throw new Abort(fail("INTERNAL", "Impossible de créer la commande pour le moment. Réessayez dans un instant."));

      await tx.insert(orderLines).values(
        priced.lines.map((l, position) => ({
          orderId,
          productSlug: l.slug,
          name: l.name,
          size: l.size ?? null,
          unitPrice: l.unitPrice,
          quantity: l.quantity,
          image: l.image,
          note: l.note ?? null,
          position,
        })),
      );
      await tx.insert(orderEvents).values({
        orderId,
        fromStatus: null,
        toStatus: "en_attente",
        actorKind: viewer ? "customer" : "guest",
        actorUserId: viewer?.userId ?? null,
      });
      // 4. Optionally remember the address on the account.
      if (viewer && input.saveAddress) {
        const where = eq(customerAddresses.userId, viewer.userId);
        const [existing] = await tx.select({ n: count() }).from(customerAddresses).where(where);
        const [same] = await tx
          .select({ id: customerAddresses.id })
          .from(customerAddresses)
          .where(
            and(
              where,
              eq(customerAddresses.street, input.address.street),
              eq(customerAddresses.building, input.address.building),
            ),
          )
          .limit(1);
        const n = existing?.n ?? 0;
        if (same) {
          await tx
            .update(customerAddresses)
            .set({ area: input.address.area, lat: input.address.lat, lng: input.address.lng })
            .where(eq(customerAddresses.id, same.id));
        } else if (n < MAX_ADDRESSES) {
          await tx.insert(customerAddresses).values({
            userId: viewer.userId,
            label: input.address.label ?? "Adresse",
            area: input.address.area,
            lat: input.address.lat,
            lng: input.address.lng,
            street: input.address.street,
            building: input.address.building,
            instructions: input.address.instructions,
            isDefault: n === 0,
          });
        }
      }

      return ok<PlacedOrder>({ orderId, trackingPath: trackingPathFor(orderId, guestToken), emailTo: email });
    });
  } catch (error) {
    if (error instanceof Abort) return error.result;
    throw error;
  }
}
