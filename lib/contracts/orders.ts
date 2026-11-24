import { z } from "zod";
import { CHANGE_PREFERENCES, type ChangePreference, type OrderStatus, type PaymentMethod } from "./enums";
import type { OrderingStatusDTO } from "./settings";
import {
  latSchema,
  lngSchema,
  looseText,
  nullableText,
  optionalEmailSchema,
  orderIdSchema,
  phoneSchema,
  quantitySchema,
  reasonSchema,
  slugSchema,
  text,
  uuidSchema,
} from "./primitives";
import { promoCodeSchema } from "./promos";

export { MAX_QUANTITY } from "./primitives";
export type { ChangePreference, OrderStatus, PaymentMethod };

/**
 * All timestamps in DTOs are epoch milliseconds (format them with `lib/format.ts`).
 * All amounts are whole dinars.
 */

// ------------------------------------------------------------------ Quote / place order

export const CartLineInputSchema = z.object({
  slug: slugSchema,
  quantity: quantitySchema,
  note: z.string().trim().max(200, "Note : 200 caractères maximum.").optional(),
});
export type CartLineInput = z.input<typeof CartLineInputSchema>;

/** Empty string from a form field means "no code". Output: string | undefined. */
const optionalPromoCode = z
  .union([z.literal(""), promoCodeSchema])
  .optional()
  .transform((v) => (v ? v : undefined));

/** The client sends slugs and quantities only; prices always come from the server. */
export const QuoteInputSchema = z.object({
  lines: z.array(CartLineInputSchema).min(1, "Votre panier est vide.").max(40, "Panier trop volumineux."),
  /** Delivery zone; null until the customer has picked an address. */
  zoneId: slugSchema.nullish().transform((v) => v ?? null),
  promoCode: optionalPromoCode,
});
export type QuoteInput = z.input<typeof QuoteInputSchema>;

export type QuoteLineStatus = "ok" | "sold_out_today" | "hidden" | "removed";

export interface QuoteLineDTO {
  slug: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  image: string | null;
  /** Anything but `ok` blocks the order until the line is removed. */
  status: QuoteLineStatus;
  note?: string;
}

export type QuotePromoStatus = "applied" | "invalid" | "account_required";

export interface QuoteDTO {
  lines: QuoteLineDTO[];
  subtotal: number;
  /** null until a zone is chosen. */
  deliveryFee: number | null;
  /** Zone chosen for the quote, null until chosen. */
  zone: { id: string; name: string; etaMin: number; etaMax: number } | null;
  freeDeliveryThreshold: number;
  /** DA still missing for free delivery (0 once reached). */
  amountToFreeDelivery: number;
  discount: number;
  /** subtotal + (deliveryFee ?? 0) - discount. Final only when `deliveryFee !== null`. */
  total: number;
  /** null when no code was sent. Promo codes are for signed-in customers only. */
  promo: { code: string; status: QuotePromoStatus; message: string | null } | null;
  ordering: OrderingStatusDTO;
  /** Open, no unavailable line, non-empty cart, zone known. */
  canOrder: boolean;
}

export const OrderAddressInputSchema = z.object({
  label: nullableText("Nom de l'adresse", 40),
  zoneId: slugSchema,
  street: text("Rue", 120, 3),
  building: looseText("Bâtiment / étage", 120),
  instructions: looseText("Instructions", 200),
});

export const OrderContactInputSchema = z.object({
  fullName: text("Nom complet", 80, 2),
  phone: phoneSchema,
});

export const PlaceOrderInputSchema = z.object({
  lines: z.array(CartLineInputSchema).min(1, "Votre panier est vide.").max(40, "Panier trop volumineux."),
  contact: OrderContactInputSchema,
  /** Guest checkout only: optional, used for the tracking link and status emails. */
  email: optionalEmailSchema,
  address: OrderAddressInputSchema,
  changePreference: z.enum(CHANGE_PREFERENCES).default("exact"),
  /** Signed-in customers only. */
  promoCode: optionalPromoCode,
  /** Signed-in customers: also save this address to the account. */
  saveAddress: z.boolean().default(false),
  /** Cloudflare Turnstile token; the server requires it for guests. */
  turnstileToken: z.string().min(1).max(4096).optional(),
});
export type PlaceOrderInput = z.input<typeof PlaceOrderInputSchema>;

export interface PlaceOrderResultDTO {
  orderId: string;
  /** `/suivi?id=LD-xxxxx` for accounts, `/suivi?id=LD-xxxxx&t=<token>` for guests. */
  trackingPath: string;
}

export const ClaimGuestOrderInputSchema = z.object({
  orderId: orderIdSchema,
  token: z.string().min(16).max(256),
});
export type ClaimGuestOrderInput = z.input<typeof ClaimGuestOrderInputSchema>;

// ------------------------------------------------------------------ Customer-facing DTOs

export interface OrderLineDTO {
  slug: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  image: string | null;
  note?: string;
}

/** One step of the customer timeline (`CUSTOMER_STEPS`); `at` is null until reached. */
export interface OrderStepDTO {
  status: OrderStatus;
  at: number | null;
}

export interface CourierInfoDTO {
  firstName: string;
  vehicle: string | null;
}

export interface OrderDTO {
  id: string;
  status: OrderStatus;
  createdAt: number;
  etaAt: number | null;
  lines: OrderLineDTO[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  promoCode: string | null;
  paymentMethod: PaymentMethod;
  changePreference: ChangePreference;
  contact: { fullName: string; phone: string };
  email: string | null;
  address: {
    label: string | null;
    zoneId: string;
    zoneName: string;
    street: string;
    building: string;
    instructions: string;
  };
  /** `account` = the signed-in owner, `guest` = holder of the tracking token. */
  access: "account" | "guest";
  /** Account owner only (null for guests): the code to give the courier. */
  handoverCode: string | null;
  steps: OrderStepDTO[];
  refusalReason: string | null;
  cancelReason: string | null;
  /** Account owner only, once a courier is assigned. */
  courier: CourierInfoDTO | null;
}

export interface OrderSummaryDTO {
  id: string;
  status: OrderStatus;
  createdAt: number;
  total: number;
  itemCount: number;
  zoneName: string;
  /** First lines, for the order card. */
  preview: { name: string; image: string | null }[];
}

export const TrackingQuerySchema = z.object({
  id: orderIdSchema,
  /** Guest tracking token. */
  t: z.string().min(16).max(256).optional(),
});
export type TrackingQuery = z.input<typeof TrackingQuerySchema>;

/** `GET /api/orders/[id]/tracking`, `Cache-Control: no-store`. */
export interface TrackingDTO {
  orderId: string;
  status: OrderStatus;
  /** Epoch ms on the server when the response was built (clients show ETAs relative to it). */
  serverTime: number;
  steps: OrderStepDTO[];
  etaAt: number | null;
  restaurant: { lat: number; lng: number; label: string };
  destination: { lat: number; lng: number; label: string };
  /** True for guests: the live map is an account perk (show the blurred teaser). */
  mapLocked: boolean;
  /** Account owner only. */
  courier: CourierInfoDTO | null;
  /** Account owner only, null until the courier posts a position. */
  position: { lat: number; lng: number; recordedAt: number } | null;
  /** Account owner only. */
  handoverCode: string | null;
  refusalReason: string | null;
  cancelReason: string | null;
}

// ------------------------------------------------------------------ Staff board

export interface BoardOrderDTO {
  id: string;
  status: OrderStatus;
  createdAt: number;
  etaAt: number | null;
  customerName: string;
  phone: string;
  /** Registered customer (true) or guest (false). */
  hasAccount: boolean;
  zoneName: string;
  street: string;
  building: string;
  instructions: string;
  lines: { name: string; quantity: number; note?: string }[];
  itemCount: number;
  total: number;
  changePreference: ChangePreference;
  promoCode: string | null;
  courier: { id: string; displayName: string } | null;
}

export interface OrderBoardDTO {
  serverTime: number;
  /** Active orders (`ACTIVE_STATUSES`), scoped to the courier's own orders for a courier. */
  orders: BoardOrderDTO[];
  /** `en_attente` orders created after the `since` the client sent: ring until acknowledged. */
  newPendingIds: string[];
}

export const BoardQuerySchema = z.object({
  /** Epoch ms of the previous poll; omitted on the first load. */
  since: z.coerce.number().int().nonnegative().optional(),
});

// ------------------------------------------------------------------ Staff actions

export const AcceptOrderInputSchema = z.object({
  id: orderIdSchema,
  /** Minutes from now until delivery. */
  etaMinutes: z.number().int().min(5, "Délai minimum : 5 minutes.").max(180, "Délai maximum : 180 minutes."),
});
export type AcceptOrderInput = z.input<typeof AcceptOrderInputSchema>;

export const RefuseOrderInputSchema = z.object({ id: orderIdSchema, reason: reasonSchema });
export type RefuseOrderInput = z.input<typeof RefuseOrderInputSchema>;

export const AdvanceOrderInputSchema = z.object({ id: orderIdSchema, to: z.enum(["preparation", "prete"]) });
export type AdvanceOrderInput = z.input<typeof AdvanceOrderInputSchema>;

export const AssignCourierInputSchema = z.object({ id: orderIdSchema, courierStaffId: uuidSchema.nullable() });
export type AssignCourierInput = z.input<typeof AssignCourierInputSchema>;

export const CancelOrderInputSchema = z.object({ id: orderIdSchema, reason: reasonSchema });
export type CancelOrderInput = z.input<typeof CancelOrderInputSchema>;

export const PickUpOrderInputSchema = z.object({ id: orderIdSchema });
export type PickUpOrderInput = z.input<typeof PickUpOrderInputSchema>;

export const DeliverOrderInputSchema = z.object({
  id: orderIdSchema,
  handoverCode: z.string().trim().regex(/^\d{3,4}$/, "Le code de remise comporte 3 ou 4 chiffres."),
  /** Required when an owner/manager delivers on behalf of the assigned courier. */
  overrideReason: reasonSchema.optional(),
});
export type DeliverOrderInput = z.input<typeof DeliverOrderInputSchema>;

/** `POST /api/courier/position` (204 on success). */
export const CourierPositionInputSchema = z.object({
  orderId: orderIdSchema,
  lat: latSchema,
  lng: lngSchema,
  /** Metres, as reported by the browser. */
  accuracy: z.number().min(0).max(100_000).nullish().transform((v) => v ?? null),
  /** Epoch ms on the courier's device; the server rejects values far from its own clock. */
  recordedAt: z.number().int().positive(),
});
export type CourierPositionInput = z.input<typeof CourierPositionInputSchema>;
