import { z } from "zod";
import { PROMO_KINDS, type PromoKind } from "./enums";
import { dinarsSchema, uuidSchema } from "./primitives";

export { PROMO_KINDS, type PromoKind };

/** Customer-typed code: trimmed and uppercased (`bienvenue-amine` → `BIENVENUE-AMINE`). */
export const promoCodeSchema = z
  .string({ error: "Saisissez un code promo." })
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{3,24}$/, "Code promo invalide (3 à 24 lettres, chiffres ou tirets).");

// ------------------------------------------------------------------ DTOs

export type PromoStatus = "active" | "scheduled" | "expired" | "used_up" | "disabled";

/** A code as the customer sees it (`getMyPromos`). Timestamps are epoch ms. */
export interface PromoDTO {
  id: string;
  code: string;
  kind: PromoKind;
  value: number;
  minSubtotal: number;
  startsAt: number | null;
  endsAt: number | null;
  isWelcome: boolean;
  /** Short French description, e.g. "500 DA offerts dès 2 000 DA d'achat". */
  label: string;
  /** False when expired, used up by this customer, or not started. */
  usable: boolean;
}

/** Back-office view of a code. */
export interface PromoAdminDTO {
  id: string;
  code: string;
  kind: PromoKind;
  value: number;
  minSubtotal: number;
  startsAt: number | null;
  endsAt: number | null;
  maxRedemptions: number | null;
  perCustomerLimit: number | null;
  active: boolean;
  isWelcome: boolean;
  /** Set for personal (welcome) codes. */
  ownerUserId: string | null;
  status: PromoStatus;
  redemptionCount: number;
  createdAt: number;
}

export interface PromoUsageDTO {
  promoId: string;
  redemptionCount: number;
  totalDiscount: number;
  recent: { orderId: string; discount: number; redeemedAt: number }[];
}

export interface WelcomePromoConfigDTO {
  active: boolean;
  kind: PromoKind;
  value: number;
  minSubtotal: number;
  validDays: number;
}

// ------------------------------------------------------------------ Inputs (promos:write)

const promoShape = z.object({
  id: uuidSchema.optional(),
  code: promoCodeSchema,
  kind: z.enum(PROMO_KINDS),
  /** percent: 1–100 · fixed: DA off · free_delivery: ignored. */
  value: dinarsSchema.default(0),
  minSubtotal: dinarsSchema.default(0),
  startsAt: z.number().int().positive().nullish().transform((v) => v ?? null),
  endsAt: z.number().int().positive().nullish().transform((v) => v ?? null),
  maxRedemptions: z.number().int().min(1).max(1_000_000).nullish().transform((v) => v ?? null),
  perCustomerLimit: z.number().int().min(1).max(1000).nullish().transform((v) => v ?? null),
  active: z.boolean().default(true),
});

const checkPromo = (p: { kind: PromoKind; value: number; startsAt: number | null; endsAt: number | null }, ctx: z.RefinementCtx) => {
  if (p.kind === "percent" && (p.value < 1 || p.value > 100)) {
    ctx.addIssue({ code: "custom", path: ["value"], message: "Le pourcentage doit être compris entre 1 et 100." });
  }
  if (p.kind === "fixed" && p.value < 1) {
    ctx.addIssue({ code: "custom", path: ["value"], message: "Indiquez le montant de la réduction." });
  }
  if (p.startsAt !== null && p.endsAt !== null && p.endsAt <= p.startsAt) {
    ctx.addIssue({ code: "custom", path: ["endsAt"], message: "La fin doit être postérieure au début." });
  }
};

export const PromoInputSchema = promoShape.superRefine(checkPromo);
export type PromoInput = z.input<typeof PromoInputSchema>;

export const SetPromoActiveInputSchema = z.object({ id: uuidSchema, active: z.boolean() });
export type SetPromoActiveInput = z.input<typeof SetPromoActiveInputSchema>;

export const WelcomePromoConfigInputSchema = z
  .object({
    active: z.boolean(),
    kind: z.enum(PROMO_KINDS),
    value: dinarsSchema.default(0),
    minSubtotal: dinarsSchema.default(0),
    validDays: z.number().int().min(1).max(365),
  })
  .superRefine((p, ctx) => checkPromo({ ...p, startsAt: null, endsAt: null }, ctx));
export type WelcomePromoConfigInput = z.input<typeof WelcomePromoConfigInputSchema>;
