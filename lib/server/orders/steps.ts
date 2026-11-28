import "server-only";
import { CUSTOMER_STEPS } from "@/lib/contracts/order-status";
import type { OrderStepDTO } from "@/lib/contracts/orders";

interface StepTimes {
  createdAt: Date;
  confirmedAt: Date | null;
  preparationAt: Date | null;
  pickedUpAt: Date | null;
  deliveredAt: Date | null;
}

/** One entry per `CUSTOMER_STEPS` status, with the time it was reached (null until then). */
export function buildSteps(o: StepTimes): OrderStepDTO[] {
  const at: Partial<Record<(typeof CUSTOMER_STEPS)[number]["status"], Date | null>> = {
    en_attente: o.createdAt,
    confirmee: o.confirmedAt,
    preparation: o.preparationAt,
    en_route: o.pickedUpAt,
    livree: o.deliveredAt,
  };
  return CUSTOMER_STEPS.map((s) => ({ status: s.status, at: at[s.status]?.getTime() ?? null }));
}

/** First word of a staff display name ("Mehdi K." -> "Mehdi"): all a customer sees of the courier. */
export const courierFirstName = (displayName: string): string => displayName.trim().split(/\s+/)[0] ?? displayName;
