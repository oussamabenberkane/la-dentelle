"use server";

import { updateTag } from "next/cache";
import { ordersUserTag } from "@/lib/contracts/cache-tags";
import type { OrderStatus } from "@/lib/contracts/enums";
import {
  AcceptOrderInputSchema,
  AdvanceOrderInputSchema,
  AssignCourierInputSchema,
  CancelOrderInputSchema,
  DeliverOrderInputSchema,
  PickUpOrderInputSchema,
  RefuseOrderInputSchema,
  type AcceptOrderInput,
  type AdvanceOrderInput,
  type AssignCourierInput,
  type CancelOrderInput,
  type DeliverOrderInput,
  type PickUpOrderInput,
  type RefuseOrderInput,
} from "@/lib/contracts/orders";
import { failValidation, ok, type ActionResult } from "@/lib/contracts/result";
import { requireStaff } from "@/lib/server/auth/dal";
import { guard } from "@/lib/server/auth/errors";
import { runTransition } from "@/lib/server/orders/run-transition";
import { assignCourierTo } from "@/lib/server/orders/transitions";

/**
 * Staff order actions (ORCHESTRATION §3.2/§3.5). Each action authorizes with the DAL, validates with
 * the contract schema, and delegates to the single status machine (`lib/server/orders/transitions.ts`),
 * which re-checks permission, assigned courier and current status inside a locked transaction.
 */

type Moved = ActionResult<{ id: string; status: OrderStatus }>;

export async function acceptOrder(input: AcceptOrderInput): Promise<Moved> {
  return guard(async () => {
    const parsed = AcceptOrderInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    return runTransition(parsed.data.id, "confirmee", "orders:accept", { etaMinutes: parsed.data.etaMinutes });
  });
}

export async function refuseOrder(input: RefuseOrderInput): Promise<Moved> {
  return guard(async () => {
    const parsed = RefuseOrderInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    return runTransition(parsed.data.id, "refusee", "orders:accept", { reason: parsed.data.reason });
  });
}

export async function advanceOrder(input: AdvanceOrderInput): Promise<Moved> {
  return guard(async () => {
    const parsed = AdvanceOrderInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    return runTransition(parsed.data.id, parsed.data.to, "orders:kitchen");
  });
}

export async function cancelOrder(input: CancelOrderInput): Promise<Moved> {
  return guard(async () => {
    const parsed = CancelOrderInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    return runTransition(parsed.data.id, "annulee", "orders:cancel", { reason: parsed.data.reason });
  });
}

export async function pickUpOrder(input: PickUpOrderInput): Promise<Moved> {
  return guard(async () => {
    const parsed = PickUpOrderInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    return runTransition(parsed.data.id, "en_route", "deliveries:own");
  });
}

/** Rate-limited (`handover`) inside the machine; the code is compared in constant time. */
export async function deliverOrder(input: DeliverOrderInput): Promise<Moved> {
  return guard(async () => {
    const parsed = DeliverOrderInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    return runTransition(parsed.data.id, "livree", "deliveries:own", {
      handoverCode: parsed.data.handoverCode,
      ...(parsed.data.overrideReason ? { reason: parsed.data.overrideReason } : {}),
    });
  });
}

export async function assignCourier(input: AssignCourierInput): Promise<ActionResult<{ id: string; courierStaffId: string | null }>> {
  return guard(async () => {
    const staff = await requireStaff("orders:assign");
    const parsed = AssignCourierInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const res = await assignCourierTo(parsed.data.id, parsed.data.courierStaffId, staff);
    if (!res.ok) return res;
    if (res.data.userId) updateTag(ordersUserTag(res.data.userId));
    return ok({ id: parsed.data.id, courierStaffId: parsed.data.courierStaffId });
  });
}
