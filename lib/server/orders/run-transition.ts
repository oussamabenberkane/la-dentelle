import "server-only";
import { updateTag } from "next/cache";
import { after } from "next/server";
import { ordersUserTag } from "@/lib/contracts/cache-tags";
import type { OrderStatus } from "@/lib/contracts/enums";
import type { Permission } from "@/lib/contracts/permissions";
import { ok, type ActionResult } from "@/lib/contracts/result";
import { requireStaff } from "../auth/dal";
import { sendOrderEmail } from "./emails/send";
import { EMAIL_FOR_STATUS } from "./emails/templates";
import { transition, type TransitionExtra } from "./transitions";

/**
 * Shared body of the admin order actions (call inside `guard()`): authorize, run the status machine,
 * invalidate the customer's order tag, then send the status email after the response. Server Actions
 * only (`updateTag` and `after` need that context).
 */
export async function runTransition(
  orderId: string,
  to: OrderStatus,
  permission: Permission,
  extra: TransitionExtra = {},
): Promise<ActionResult<{ id: string; status: OrderStatus }>> {
  const staff = await requireStaff(permission);
  const res = await transition(orderId, to, staff, extra);
  if (!res.ok) return res;
  if (res.data.userId) updateTag(ordersUserTag(res.data.userId));
  const kind = EMAIL_FOR_STATUS[to];
  if (kind && res.data.hasEmail) after(() => sendOrderEmail(orderId, kind));
  return ok({ id: orderId, status: to });
}
