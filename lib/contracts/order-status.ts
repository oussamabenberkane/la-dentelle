import { ORDER_STATUSES, type OrderStatus, type StaffRole } from "./enums";

export { ORDER_STATUSES, type OrderStatus };

/**
 * Order lifecycle (ORCHESTRATION §3.2):
 * `en_attente → confirmee → preparation → prete → en_route → livree`.
 * Terminal: `livree`, `refusee` (only from `en_attente`), `annulee` (staff, any non-terminal state).
 * Customers cannot cancel. Every transition writes `order_events` and the audit log.
 */

/** Full FR labels (reuse today's wording). */
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  en_attente: "En attente de confirmation",
  confirmee: "Commande Confirmée",
  preparation: "Préparation Cuisine",
  prete: "Prête",
  en_route: "En Livraison",
  livree: "Livrée",
  refusee: "Refusée",
  annulee: "Annulée",
};

/** Short labels for chips and compact lists (today's `STATUS_LABEL`, extended). */
export const ORDER_STATUS_SHORT: Record<OrderStatus, string> = {
  en_attente: "En attente",
  confirmee: "Confirmée",
  preparation: "En cuisine",
  prete: "Prête",
  en_route: "En livraison",
  livree: "Livrée",
  refusee: "Refusée",
  annulee: "Annulée",
};

export const TERMINAL_STATUSES = ["livree", "refusee", "annulee"] as const satisfies readonly OrderStatus[];
/** Statuses shown on the live board. */
export const ACTIVE_STATUSES = ["en_attente", "confirmee", "preparation", "prete", "en_route"] as const satisfies readonly OrderStatus[];

export const isTerminalStatus = (s: OrderStatus): boolean => (TERMINAL_STATUSES as readonly OrderStatus[]).includes(s);
export const isActiveStatus = (s: OrderStatus): boolean => (ACTIVE_STATUSES as readonly OrderStatus[]).includes(s);

export interface CustomerStep {
  status: OrderStatus;
  label: string;
  short: string;
  /** Material Symbols name (UI agents add new names to `ICONS` in scripts/fetch-icons.mjs). */
  icon: string;
}

/**
 * Timeline shown to the customer on `/suivi`. `prete` has no step of its own: it displays as
 * "Préparation Cuisine" (see `customerStepIndex`). `refusee` / `annulee` leave the timeline.
 */
export const CUSTOMER_STEPS: readonly CustomerStep[] = [
  { status: "en_attente", label: "En attente de confirmation", short: "En attente", icon: "schedule" },
  { status: "confirmee", label: "Commande Confirmée", short: "Reçue", icon: "check" },
  { status: "preparation", label: "Préparation Cuisine", short: "En cuisine", icon: "skillet" },
  { status: "en_route", label: "En Livraison", short: "En route", icon: "local_shipping" },
  { status: "livree", label: "Livrée", short: "Livrée", icon: "done_all" },
];

/** Index in `CUSTOMER_STEPS` for a status; -1 for `refusee` / `annulee`. */
export function customerStepIndex(status: OrderStatus): number {
  if (status === "prete") return CUSTOMER_STEPS.findIndex((s) => s.status === "preparation");
  return CUSTOMER_STEPS.findIndex((s) => s.status === status);
}

// ------------------------------------------------------------------ Transitions

/** Permissions used by transitions (the full matrix lives in `permissions.ts`, owned by AUTH). */
export type TransitionPermission = "orders:accept" | "orders:kitchen" | "orders:cancel" | "deliveries:own";

export interface TransitionRule {
  from: OrderStatus;
  to: OrderStatus;
  /** Permission the actor needs. */
  permission: TransitionPermission;
  /** French label of the action button. */
  action: string;
  /** For `deliveries:own`: the actor must be the order's assigned courier... */
  requiresAssignedCourier: boolean;
  /** ...unless their role is listed here (owner / manager override). */
  overrideRoles: readonly StaffRole[];
  /** A reason is always required (refuse, cancel). */
  reasonRequired: boolean;
  /** A reason is required only when an override role acts without being the assigned courier. */
  overrideReasonRequired: boolean;
  /** The customer's handover code must be supplied (`en_route → livree`). */
  requiresHandoverCode: boolean;
  /** The actor sets the ETA (`en_attente → confirmee`). */
  setsEta: boolean;
}

const rule = (r: Pick<TransitionRule, "from" | "to" | "permission" | "action"> & Partial<TransitionRule>): TransitionRule => ({
  requiresAssignedCourier: false,
  overrideRoles: [],
  reasonRequired: false,
  overrideReasonRequired: false,
  requiresHandoverCode: false,
  setsEta: false,
  ...r,
});

const CANCELLABLE: readonly OrderStatus[] = ["en_attente", "confirmee", "preparation", "prete", "en_route"];

export const TRANSITIONS: readonly TransitionRule[] = [
  rule({ from: "en_attente", to: "confirmee", permission: "orders:accept", action: "Accepter", setsEta: true }),
  rule({ from: "en_attente", to: "refusee", permission: "orders:accept", action: "Refuser", reasonRequired: true }),
  rule({ from: "confirmee", to: "preparation", permission: "orders:kitchen", action: "Lancer la préparation" }),
  rule({ from: "preparation", to: "prete", permission: "orders:kitchen", action: "Marquer comme prête" }),
  rule({
    from: "prete",
    to: "en_route",
    permission: "deliveries:own",
    action: "Partir en livraison",
    requiresAssignedCourier: true,
    overrideRoles: ["owner", "manager"],
  }),
  rule({
    from: "en_route",
    to: "livree",
    permission: "deliveries:own",
    action: "Confirmer la livraison",
    requiresAssignedCourier: true,
    overrideRoles: ["owner", "manager"],
    overrideReasonRequired: true,
    requiresHandoverCode: true,
  }),
  ...CANCELLABLE.map((from) =>
    rule({ from, to: "annulee", permission: "orders:cancel", action: "Annuler la commande", reasonRequired: true }),
  ),
];

export function getTransition(from: OrderStatus, to: OrderStatus): TransitionRule | undefined {
  return TRANSITIONS.find((t) => t.from === from && t.to === to);
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return getTransition(from, to) !== undefined;
}

/** Transitions available from a status (forward steps first, cancel last). */
export function transitionsFrom(from: OrderStatus): TransitionRule[] {
  return TRANSITIONS.filter((t) => t.from === from);
}

/**
 * Courier assignment is not a status change: `orders:assign` (owner, manager) at any time before
 * `en_route`. Unassigning follows the same rule.
 */
export const ASSIGNABLE_STATUSES = ["en_attente", "confirmee", "preparation", "prete"] as const satisfies readonly OrderStatus[];

export const canAssignCourier = (status: OrderStatus): boolean => (ASSIGNABLE_STATUSES as readonly OrderStatus[]).includes(status);

// ------------------------------------------------------------------ Guest link expiry (CR-8)

/**
 * Privacy: a GUEST tracking link (`?t=` token) stops granting access this many hours after the order
 * reached a final status (`livree`, `refusee`, `annulee`). Customers and staff are not affected, and
 * the link is untouched while the order is in progress.
 */
export const GUEST_LINK_TTL_HOURS = 5;

/** When the order reached its final status, from the status timestamps already stored (null while live). */
export function terminalAt(o: {
  status: OrderStatus;
  deliveredAt: Date | null;
  refusedAt: Date | null;
  cancelledAt: Date | null;
  updatedAt: Date;
}): Date | null {
  if (!isTerminalStatus(o.status)) return null;
  const at = o.status === "livree" ? o.deliveredAt : o.status === "refusee" ? o.refusedAt : o.cancelledAt;
  return at ?? o.updatedAt;
}

/** True when a guest link no longer grants access to this order. */
export function isGuestLinkExpired(
  o: Parameters<typeof terminalAt>[0],
  now: number = Date.now(),
): boolean {
  const at = terminalAt(o);
  return at !== null && now - at.getTime() > GUEST_LINK_TTL_HOURS * 3_600_000;
}
