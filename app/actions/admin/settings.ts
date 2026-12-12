"use server";

import { eq } from "drizzle-orm";
import { closures, openingHours, settings } from "@/db/schema";
import { CACHE_TAGS } from "@/lib/contracts/cache-tags";
import { algiersDateKey, bookableHours, getOpeningState } from "@/lib/contracts/opening-hours";
import { fail, failValidation, ok, type ActionResult } from "@/lib/contracts/result";
import {
  ClosureInputSchema,
  DeliverySettingsInputSchema,
  OpeningHoursInputSchema,
  RemoveClosureInputSchema,
  RestaurantInfoInputSchema,
  SetOrderingPausedInputSchema,
  SetWeekendOrderingInputSchema,
  type ClosureDTO,
  type ClosureInput,
  type DeliverySettingsInput,
  type OpeningHoursInput,
  type RemoveClosureInput,
  type RestaurantInfoDTO,
  type RestaurantInfoInput,
  type SetOrderingPausedInput,
  type SetWeekendOrderingInput,
} from "@/lib/contracts/settings";
import { writeAudit } from "@/lib/server/audit";
import { requireStaff } from "@/lib/server/auth/dal";
import { guard } from "@/lib/server/auth/errors";
import { changedFields, invalidate, isUniqueViolation, requireAnyStaff } from "@/lib/server/catalogue/action-utils";
import { getDb } from "@/lib/server/db";
import { toRestaurantInfo } from "@/lib/server/settings/read";
import { isInServiceArea } from "@/lib/server/settings/service-area";

/**
 * Restaurant settings mutations. `settings:write`, except `setOrderingPaused` which the kitchen may
 * also call (`orders:accept`) to pause from the order board. All invalidate the `settings` tag.
 */

const MISSING_SETTINGS = "Les réglages du restaurant sont introuvables. Lancez la préparation des données (db:seed).";

export async function saveRestaurantInfo(input: RestaurantInfoInput): Promise<ActionResult<RestaurantInfoDTO>> {
  return guard(async () => {
    const actor = await requireStaff("settings:write");
    const parsed = RestaurantInfoInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const data = parsed.data;
    if (!isInServiceArea(data.lat, data.lng)) {
      return fail("VALIDATION", "Les coordonnées ne sont pas à Béjaïa. Vérifiez la latitude et la longitude.", {
        lat: "Latitude hors de Béjaïa (attendu entre 36,55 et 36,95).",
        lng: "Longitude hors de Béjaïa (attendu entre 4,75 et 5,35).",
      });
    }

    const row = await getDb().transaction(async (tx) => {
      const [before] = await tx.select().from(settings).where(eq(settings.id, 1)).for("update");
      if (!before) return null;
      const [saved] = await tx
        .update(settings)
        .set({
          restaurantName: data.name,
          phone: data.phone,
          conciergePhone: data.conciergePhone,
          whatsapp: data.whatsapp,
          address: data.address,
          lat: data.lat,
          lng: data.lng,
        })
        .where(eq(settings.id, 1))
        .returning();
      await writeAudit({
        actor,
        action: "settings.restaurant",
        entity: "settings",
        diff: changedFields({ ...toRestaurantInfo(before) }, { ...toRestaurantInfo(saved) }),
        tx,
      });
      return saved;
    });
    if (!row) return fail("INTERNAL", MISSING_SETTINGS);

    invalidate([CACHE_TAGS.settings]);
    return ok(toRestaurantInfo(row));
  });
}

/** Replaces the weekly schedule (Algiers time; `closes <= opens` runs past midnight). An empty list means "never open". */
export async function saveOpeningHours(week: OpeningHoursInput): Promise<ActionResult<{ count: number }>> {
  return guard(async () => {
    const actor = await requireStaff("settings:write");
    const parsed = OpeningHoursInputSchema.safeParse(week);
    if (!parsed.success) return failValidation(parsed.error);

    // Identical ranges are redundant (overlaps are merged when the hours are evaluated).
    const seen = new Set<string>();
    const ranges = parsed.data.filter((r) => {
      const key = `${r.weekday}|${r.opens}|${r.closes}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    await getDb().transaction(async (tx) => {
      await tx.delete(openingHours);
      if (ranges.length > 0) await tx.insert(openingHours).values(ranges);
      await writeAudit({ actor, action: "settings.hours", entity: "opening_hours", diff: { ranges }, tx });
    });

    invalidate([CACHE_TAGS.settings]);
    return ok({ count: ranges.length });
  });
}

/** Closes the restaurant for a whole Algiers day (today or later). One closure per date. */
export async function addClosure(input: ClosureInput): Promise<ActionResult<ClosureDTO>> {
  return guard(async () => {
    const actor = await requireStaff("settings:write");
    const parsed = ClosureInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const { date, reason } = parsed.data;
    if (date < algiersDateKey(Date.now())) {
      return fail("VALIDATION", "Choisissez aujourd'hui ou une date à venir.", { date: "Cette date est passée." });
    }

    try {
      const row = await getDb().transaction(async (tx) => {
        const [saved] = await tx.insert(closures).values({ date, reason }).returning();
        await writeAudit({ actor, action: "settings.closure.add", entity: "closure", entityId: saved.id, diff: { date, reason }, tx });
        return saved;
      });
      invalidate([CACHE_TAGS.settings]);
      return ok({ id: row.id, date: row.date, reason: row.reason });
    } catch (error) {
      if (isUniqueViolation(error)) {
        return fail("CONFLICT", "Une fermeture est déjà enregistrée à cette date.", { date: "Déjà fermé ce jour-là." });
      }
      throw error;
    }
  });
}

export async function removeClosure(input: RemoveClosureInput): Promise<ActionResult<{ id: string }>> {
  return guard(async () => {
    const actor = await requireStaff("settings:write");
    const parsed = RemoveClosureInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);

    const removed = await getDb().transaction(async (tx) => {
      const [row] = await tx.delete(closures).where(eq(closures.id, parsed.data.id)).returning();
      if (row) await writeAudit({ actor, action: "settings.closure.remove", entity: "closure", entityId: row.id, diff: { date: row.date }, tx });
      return row ?? null;
    });
    if (!removed) return fail("NOT_FOUND", "Cette fermeture n'existe plus. Actualisez la page.");

    invalidate([CACHE_TAGS.settings]);
    return ok({ id: removed.id });
  });
}

/**
 * The pause switch: stops new orders at once (the message is shown to diners). `settings:write` OR
 * `orders:accept`, so the kitchen can pause from the board. Resuming clears the message.
 */
export async function setOrderingPaused(
  input: SetOrderingPausedInput,
): Promise<ActionResult<{ paused: boolean; pauseMessage: string | null }>> {
  return guard(async () => {
    const actor = await requireAnyStaff("settings:write", "orders:accept");
    const parsed = SetOrderingPausedInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const paused = parsed.data.paused;
    const pauseMessage = paused ? parsed.data.message : null;

    const row = await getDb().transaction(async (tx) => {
      const [before] = await tx.select().from(settings).where(eq(settings.id, 1)).for("update");
      if (!before) return null;
      const [saved] = await tx
        .update(settings)
        .set({ orderingPaused: paused, pauseMessage })
        .where(eq(settings.id, 1))
        .returning();
      await writeAudit({
        actor,
        action: paused ? "settings.pause" : "settings.resume",
        entity: "settings",
        diff: { wasPaused: before.orderingPaused, paused, message: pauseMessage },
        tx,
      });
      return saved;
    });
    if (!row) return fail("INTERNAL", MISSING_SETTINGS);

    invalidate([CACHE_TAGS.settings]);
    return ok({ paused: row.orderingPaused, pauseMessage: row.pauseMessage });
  });
}

/** Opens immediately until the next scheduled closing, or closes until the next scheduled opening. */
export async function setManualOrderingOpen(open: boolean): Promise<ActionResult<{ open: boolean }>> {
  return guard(async () => {
    const actor = await requireAnyStaff("settings:write", "orders:accept");
    if (typeof open !== "boolean") return fail("VALIDATION", "Action invalide.");
    const now = Date.now();
    await getDb().transaction(async (tx) => {
      const [before] = await tx.select().from(settings).where(eq(settings.id, 1)).for("update");
      if (!before) throw new Error(MISSING_SETTINGS);
      const [hours, closureRows] = await Promise.all([
        tx.select({ weekday: openingHours.weekday, opens: openingHours.opens, closes: openingHours.closes }).from(openingHours),
        tx.select({ date: closures.date }).from(closures),
      ]);
      const schedule = bookableHours(hours, before.weekendOrdering);
      const nextOpeningAt = getOpeningState(schedule, closureRows, false, now).nextOpeningAt;
      // Manual opening may override a closure or the weekend switch, but still ends at the
      // next closing time in the weekly hours.
      const regularHours = getOpeningState(hours, [], false, now);
      const nextClosingAt = regularHours.closesAt ?? (regularHours.nextOpeningAt === null
        ? null
        : getOpeningState(hours, [], false, regularHours.nextOpeningAt).closesAt);
      const until = open ? nextClosingAt : nextOpeningAt;
      await tx.update(settings).set({
        orderingOverride: open ? "open" : "closed",
        orderingOverrideUntil: until === null ? null : new Date(until),
        orderingPaused: false,
        pauseMessage: null,
      }).where(eq(settings.id, 1));
      await writeAudit({
        actor,
        action: open ? "settings.open" : "settings.close",
        entity: "settings",
        diff: { from: before.orderingOverride, to: open ? "open" : "closed", until },
        tx,
      });
    });
    invalidate([CACHE_TAGS.settings]);
    return ok({ open });
  });
}

/** Takes or refuses orders on Friday and Saturday. The weekly hours are kept either way. `settings:write`. */
export async function setWeekendOrdering(input: SetWeekendOrderingInput): Promise<ActionResult<{ enabled: boolean }>> {
  return guard(async () => {
    const actor = await requireStaff("settings:write");
    const parsed = SetWeekendOrderingInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const { enabled } = parsed.data;

    const row = await getDb().transaction(async (tx) => {
      const [before] = await tx.select().from(settings).where(eq(settings.id, 1)).for("update");
      if (!before) return null;
      const [saved] = await tx.update(settings).set({ weekendOrdering: enabled }).where(eq(settings.id, 1)).returning();
      await writeAudit({
        actor,
        action: "settings.weekend",
        entity: "settings",
        diff: { weekendOrdering: { from: before.weekendOrdering, to: saved.weekendOrdering } },
        tx,
      });
      return saved;
    });
    if (!row) return fail("INTERNAL", MISSING_SETTINGS);

    invalidate([CACHE_TAGS.settings]);
    return ok({ enabled: row.weekendOrdering });
  });
}

/** Delivery fee, announced delivery window and the subtotal from which delivery is free. */
export async function saveDeliverySettings(input: DeliverySettingsInput): Promise<ActionResult<{ saved: true }>> {
  return guard(async () => {
    const actor = await requireStaff("settings:write");
    const parsed = DeliverySettingsInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const { deliveryFee, etaMin, etaMax, freeDeliveryThreshold } = parsed.data;

    const row = await getDb().transaction(async (tx) => {
      const [before] = await tx.select().from(settings).where(eq(settings.id, 1)).for("update");
      if (!before) return null;
      const values = { deliveryFee, deliveryEtaMin: etaMin, deliveryEtaMax: etaMax, freeDeliveryThreshold };
      const [saved] = await tx.update(settings).set(values).where(eq(settings.id, 1)).returning();
      await writeAudit({
        actor,
        action: "settings.delivery",
        entity: "settings",
        diff: changedFields(
          {
            deliveryFee: before.deliveryFee,
            deliveryEtaMin: before.deliveryEtaMin,
            deliveryEtaMax: before.deliveryEtaMax,
            freeDeliveryThreshold: before.freeDeliveryThreshold,
          },
          values,
        ),
        tx,
      });
      return saved;
    });
    if (!row) return fail("INTERNAL", MISSING_SETTINGS);

    invalidate([CACHE_TAGS.settings]);
    return ok({ saved: true });
  });
}
