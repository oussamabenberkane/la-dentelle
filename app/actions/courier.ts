"use server";

import { and, eq } from "drizzle-orm";
import { orders, staffMembers } from "@/db/schema";
import {
  ReportDeliveryIssueInputSchema,
  SetAvailabilityInputSchema,
  type ReportDeliveryIssueInput,
  type SetAvailabilityInput,
} from "@/lib/contracts/orders";
import { fail, failValidation, ok, type ActionResult } from "@/lib/contracts/result";
import { writeAudit } from "@/lib/server/audit";
import { requireStaff } from "@/lib/server/auth/dal";
import { guard } from "@/lib/server/auth/errors";
import { getDb } from "@/lib/server/db";

/**
 * Courier-only actions (`deliveries:own`). They only ever touch the signed-in courier's own row or an
 * order assigned to them, whatever ids the client sends.
 */

/** Flag (or clear, with `reason: null`) a failed handover on one of my en-route orders. The order stays `en_route`. */
export async function reportDeliveryIssue(input: ReportDeliveryIssueInput): Promise<ActionResult<{ id: string; reason: string | null }>> {
  return guard(async () => {
    const viewer = await requireStaff("deliveries:own");
    const parsed = ReportDeliveryIssueInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const { id, reason } = parsed.data;
    const updated = await getDb().transaction(async (tx) => {
      const rows = await tx
        .update(orders)
        .set({ deliveryIssue: reason, deliveryIssueAt: reason ? new Date() : null })
        .where(and(eq(orders.id, id), eq(orders.courierStaffId, viewer.staff.id), eq(orders.status, "en_route")))
        .returning({ id: orders.id });
      if (rows.length === 0) return false;
      await writeAudit({ actor: viewer, action: reason ? "order.delivery_issue" : "order.delivery_issue_clear", entity: "order", entityId: id, diff: reason ? { reason } : undefined, tx });
      return true;
    });
    if (!updated) return fail("CONFLICT", "Cette commande n'est plus en livraison avec vous. Actualisez l'écran.");
    return ok({ id, reason });
  });
}

/** The courier's own on-duty switch. */
export async function setMyAvailability(input: SetAvailabilityInput): Promise<ActionResult<{ available: boolean }>> {
  return guard(async () => {
    const viewer = await requireStaff("deliveries:own");
    const parsed = SetAvailabilityInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    await getDb().transaction(async (tx) => {
      await tx.update(staffMembers).set({ available: parsed.data.available }).where(eq(staffMembers.id, viewer.staff.id));
      await writeAudit({ actor: viewer, action: "staff.availability", entity: "staff", entityId: viewer.staff.id, diff: { available: parsed.data.available }, tx });
    });
    return ok({ available: parsed.data.available });
  });
}
