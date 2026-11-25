import "server-only";
import { and, eq } from "drizzle-orm";
import { orderEvents, orders, promoRedemptions, staffMembers } from "@/db/schema";
import type { OrderStatus } from "@/lib/contracts/enums";
import { ORDER_STATUS_SHORT, canAssignCourier, getTransition } from "@/lib/contracts/order-status";
import { roleCan } from "@/lib/contracts/permissions";
import { fail, ok, type ActionResult } from "@/lib/contracts/result";
import { writeAudit } from "../audit";
import type { StaffViewer } from "../auth/dal";
import { getDb } from "../db";
import { limit, rateLimitMessage } from "../security/ratelimit";
import { safeEqual } from "./tokens";

/**
 * THE status machine. Every status change goes through `transition()`:
 * - one transaction, the order row locked (`for update`) and re-read, so two staff accepting the same
 *   order, or a step skipped, can never both succeed;
 * - `TRANSITIONS` (lib/contracts/order-status.ts) decides what is allowed and which permission it needs;
 * - the courier rules (assigned courier, owner/manager override with a reason, handover code) live here;
 * - it writes `order_events` and the audit log, sets the timestamps/ETA, restores a promo redemption on
 *   refusal/cancellation, and returns what the action needs to invalidate tags and send the email.
 */

class Abort extends Error {
  constructor(readonly result: ReturnType<typeof fail>) {
    super(result.message);
  }
}

export interface TransitionExtra {
  /** `en_attente → confirmee`: minutes from now until delivery. */
  etaMinutes?: number;
  /** Refusal / cancellation reason, or the override reason when a manager delivers for a courier. */
  reason?: string;
  /** `en_route → livree`: the code the customer gives the courier. */
  handoverCode?: string;
}

export interface TransitionResult {
  id: string;
  from: OrderStatus;
  to: OrderStatus;
  /** Owner account (for `updateTag(orders:user:<id>)`), null for guests. */
  userId: string | null;
  /** True when the order has an email address (a status email may be sent). */
  hasEmail: boolean;
  /** An owner/manager acted on a delivery step on behalf of the assigned courier. */
  override: boolean;
}

const AUDIT_ACTION: Partial<Record<OrderStatus, string>> = {
  confirmee: "order.accept",
  refusee: "order.refuse",
  preparation: "order.prepare",
  prete: "order.ready",
  en_route: "order.pickup",
  livree: "order.deliver",
  annulee: "order.cancel",
};

export async function transition(
  orderId: string,
  to: OrderStatus,
  actor: StaffViewer,
  extra: TransitionExtra = {},
  now = Date.now(),
): Promise<ActionResult<TransitionResult>> {
  // The handover code has 3-4 digits: attempts are throttled per order + courier BEFORE the
  // transaction (no network call while the row is locked).
  if (to === "livree") {
    const rl = await limit("handover", `${orderId}:${actor.staff.id}`);
    if (!rl.ok) return fail("RATE_LIMITED", rateLimitMessage(rl.retryAfterSec));
  }

  try {
    return await getDb().transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update").limit(1);
      if (!order) throw new Abort(fail("NOT_FOUND", "Commande introuvable."));

      const rule = getTransition(order.status, to);
      if (!rule) {
        throw new Abort(
          fail("CONFLICT", `Cette action n'est plus possible : la commande est déjà « ${ORDER_STATUS_SHORT[order.status]} ». Actualisez l'écran.`),
        );
      }
      if (!actor.staff.permissions.includes(rule.permission)) {
        throw new Abort(fail("FORBIDDEN", "Votre rôle ne permet pas cette action."));
      }

      // Courier steps: the assigned courier, or an override role.
      let override = false;
      let takeOver = false;
      if (rule.requiresAssignedCourier && order.courierStaffId !== actor.staff.id) {
        if (!rule.overrideRoles.includes(actor.staff.role)) {
          throw new Abort(fail("FORBIDDEN", "Cette commande n'est pas assignée à votre compte."));
        }
        override = true;
        takeOver = order.courierStaffId === null && to === "en_route";
      }

      const reason = extra.reason?.trim() || null;
      if ((rule.reasonRequired || (override && rule.overrideReasonRequired)) && !reason) {
        throw new Abort(
          fail("VALIDATION", override && !rule.reasonRequired ? "Indiquez pourquoi vous confirmez à la place du livreur." : "Indiquez un motif.", {
            reason: "Motif requis.",
          }),
        );
      }
      if (rule.setsEta && (!extra.etaMinutes || extra.etaMinutes < 5 || extra.etaMinutes > 180)) {
        throw new Abort(fail("VALIDATION", "Indiquez un délai de livraison entre 5 et 180 minutes.", { etaMinutes: "Délai requis (5 à 180 minutes)." }));
      }
      if (rule.requiresHandoverCode && !(extra.handoverCode && safeEqual(extra.handoverCode.trim(), order.handoverCode))) {
        throw new Abort(
          fail("VALIDATION", "Code de remise incorrect. Demandez-le de nouveau au client.", { handoverCode: "Code incorrect." }),
        );
      }

      const at = new Date(now);
      const patch: Partial<typeof orders.$inferInsert> = { status: to };
      switch (to) {
        case "confirmee":
          patch.confirmedAt = at;
          patch.etaAt = new Date(now + (extra.etaMinutes ?? 0) * 60_000);
          break;
        case "preparation":
          patch.preparationAt = at;
          break;
        case "prete":
          patch.readyAt = at;
          break;
        case "en_route":
          patch.pickedUpAt = at;
          if (takeOver) patch.courierStaffId = actor.staff.id;
          break;
        case "livree":
          patch.deliveredAt = at;
          break;
        case "refusee":
          patch.refusedAt = at;
          patch.refusalReason = reason;
          break;
        case "annulee":
          patch.cancelledAt = at;
          patch.cancelReason = reason;
          break;
        default:
          break;
      }

      // Conditional on the status we validated: belt and braces next to the row lock.
      const updated = await tx
        .update(orders)
        .set(patch)
        .where(and(eq(orders.id, orderId), eq(orders.status, order.status)))
        .returning({ id: orders.id });
      if (updated.length === 0) throw new Abort(fail("CONFLICT", "La commande vient d'être modifiée. Actualisez l'écran."));

      // A refused or cancelled order gives the promo code back (a welcome code must not be burned).
      if (to === "refusee" || to === "annulee") {
        await tx.delete(promoRedemptions).where(eq(promoRedemptions.orderId, orderId));
      }

      await tx.insert(orderEvents).values({
        orderId,
        fromStatus: order.status,
        toStatus: to,
        actorKind: "staff",
        actorStaffId: actor.staff.id,
        reason: reason ?? (override ? "Action au nom du livreur" : null),
      });
      await writeAudit({
        actor,
        action: AUDIT_ACTION[to] ?? "order.transition",
        entity: "order",
        entityId: orderId,
        diff: { from: order.status, to, ...(reason ? { reason } : {}), ...(override ? { override: true } : {}), ...(extra.etaMinutes ? { etaMinutes: extra.etaMinutes } : {}) },
        tx,
      });

      return ok<TransitionResult>({ id: orderId, from: order.status, to, userId: order.userId, hasEmail: Boolean(order.email), override });
    });
  } catch (error) {
    if (error instanceof Abort) return error.result;
    throw error;
  }
}

/** Assign (or unassign with null) the courier of an order, any time before `en_route`. */
export async function assignCourierTo(
  orderId: string,
  courierStaffId: string | null,
  actor: StaffViewer,
): Promise<ActionResult<{ id: string; userId: string | null }>> {
  try {
    return await getDb().transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update").limit(1);
      if (!order) throw new Abort(fail("NOT_FOUND", "Commande introuvable."));
      if (!canAssignCourier(order.status)) {
        throw new Abort(fail("CONFLICT", `On ne peut plus changer le livreur : la commande est « ${ORDER_STATUS_SHORT[order.status]} ».`));
      }
      let courierName: string | null = null;
      if (courierStaffId) {
        const [c] = await tx.select().from(staffMembers).where(eq(staffMembers.id, courierStaffId)).limit(1);
        if (!c || !c.active || !roleCan(c.role, "deliveries:own")) {
          throw new Abort(fail("VALIDATION", "Ce membre de l'équipe ne peut pas livrer.", { courierStaffId: "Livreur invalide." }));
        }
        courierName = c.displayName;
      }
      await tx.update(orders).set({ courierStaffId }).where(eq(orders.id, orderId));
      await writeAudit({
        actor,
        action: courierStaffId ? "order.assign" : "order.unassign",
        entity: "order",
        entityId: orderId,
        diff: { courier: courierName, previousCourierId: order.courierStaffId },
        tx,
      });
      return ok({ id: orderId, userId: order.userId });
    });
  } catch (error) {
    if (error instanceof Abort) return error.result;
    throw error;
  }
}
