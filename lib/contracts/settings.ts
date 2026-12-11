import { z } from "zod";
import type { ClosureDay, OpeningRange } from "./opening-hours";
import {
  dateKeySchema,
  displayPhoneSchema,
  dinarsSchema,
  latSchema,
  lngSchema,
  looseText,
  nullableText,
  slugSchema,
  text,
  timeOfDaySchema,
  uuidSchema,
} from "./primitives";

// ------------------------------------------------------------------ DTOs

export interface RestaurantInfoDTO {
  name: string;
  phone: string;
  conciergePhone: string | null;
  whatsapp: string | null;
  address: string;
  /** Departure point of the courier route. */
  lat: number;
  lng: number;
}

/** One opening range (see `opening-hours.ts` for the conventions). */
export type OpeningRangeDTO = OpeningRange;

export interface ClosureDTO extends ClosureDay {
  id: string;
  reason: string;
}

export interface StorefrontSettingsDTO {
  restaurant: RestaurantInfoDTO;
  /** Subtotal (DA) from which delivery is free. */
  freeDeliveryThreshold: number;
  hours: OpeningRangeDTO[];
  closures: ClosureDTO[];
  paused: boolean;
  pauseMessage: string | null;
  /** False: no orders on Friday and Saturday (apply with `bookableHours`). */
  weekendOrdering: boolean;
}

/** Request-time ordering state (never cached). Timestamps are epoch ms. */
export interface OrderingStatusDTO {
  state: "open" | "closed" | "paused";
  /** French message to show when not open (pause message, or "Réouverture à 18:00"). */
  message: string | null;
  /** End of the current opening interval while open. */
  closesAt: number | null;
  nextOpeningAt: number | null;
}

/** Delivery zone as the storefront needs it. */
export interface ZoneDTO {
  id: string;
  name: string;
  /** Lowercase, accent-free words matched by the delivery estimator. */
  aliases: string[];
  fee: number;
  etaMin: number;
  etaMax: number;
  lat: number;
  lng: number;
}

export interface ZoneAdminDTO extends ZoneDTO {
  active: boolean;
  sort: number;
}

// ------------------------------------------------------------------ Inputs (admin)

export const RestaurantInfoInputSchema = z.object({
  name: text("Nom", 80, 2),
  phone: displayPhoneSchema,
  conciergePhone: displayPhoneSchema.nullish().transform((v) => v ?? null),
  whatsapp: displayPhoneSchema.nullish().transform((v) => v ?? null),
  address: text("Adresse", 200, 5),
  lat: latSchema,
  lng: lngSchema,
});
export type RestaurantInfoInput = z.input<typeof RestaurantInfoInputSchema>;

export const OpeningRangeInputSchema = z
  .object({
    weekday: z.number().int().min(0).max(6),
    opens: timeOfDaySchema,
    closes: timeOfDaySchema,
  })
  .refine((r) => r.opens !== r.closes, { message: "L'ouverture et la fermeture doivent être différentes.", path: ["closes"] });

/** Replaces the whole weekly schedule (max 4 ranges per day). */
export const OpeningHoursInputSchema = z
  .array(OpeningRangeInputSchema)
  .max(28, "Trop de plages horaires.")
  .refine(
    (ranges) => {
      const perDay = new Map<number, number>();
      for (const r of ranges) perDay.set(r.weekday, (perDay.get(r.weekday) ?? 0) + 1);
      return [...perDay.values()].every((n) => n <= 4);
    },
    { message: "4 plages horaires maximum par jour." },
  );
export type OpeningHoursInput = z.input<typeof OpeningHoursInputSchema>;

export const ClosureInputSchema = z.object({
  date: dateKeySchema,
  reason: looseText("Motif", 120),
});
export type ClosureInput = z.input<typeof ClosureInputSchema>;

export const RemoveClosureInputSchema = z.object({ id: uuidSchema });
export type RemoveClosureInput = z.input<typeof RemoveClosureInputSchema>;

export const SetOrderingPausedInputSchema = z.object({
  paused: z.boolean(),
  message: nullableText("Message", 200),
});
export type SetOrderingPausedInput = z.input<typeof SetOrderingPausedInputSchema>;

export const SetWeekendOrderingInputSchema = z.object({ enabled: z.boolean() });
export type SetWeekendOrderingInput = z.input<typeof SetWeekendOrderingInputSchema>;

export const DeliverySettingsInputSchema = z.object({
  freeDeliveryThreshold: dinarsSchema,
});
export type DeliverySettingsInput = z.input<typeof DeliverySettingsInputSchema>;

export const ZoneInputSchema = z
  .object({
    id: slugSchema,
    name: text("Nom", 80, 2),
    aliases: z
      .array(z.string().trim().toLowerCase().min(2).max(60))
      .max(20, "20 alias maximum.")
      .default([]),
    fee: dinarsSchema,
    etaMin: z.number().int().min(1).max(240),
    etaMax: z.number().int().min(1).max(240),
    lat: latSchema,
    lng: lngSchema,
    active: z.boolean().default(true),
  })
  .refine((z0) => z0.etaMax >= z0.etaMin, { message: "Le délai maximum doit être supérieur ou égal au minimum.", path: ["etaMax"] });
export type ZoneInput = z.input<typeof ZoneInputSchema>;

export const DeleteZoneInputSchema = z.object({ id: slugSchema });
export const ReorderZonesInputSchema = z.object({ ids: z.array(slugSchema).min(1).max(100) });
export type ReorderZonesInput = z.input<typeof ReorderZonesInputSchema>;
