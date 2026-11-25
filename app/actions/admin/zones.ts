"use server";

import { count, eq, inArray, max, ne } from "drizzle-orm";
import { deliveryZones, orders } from "@/db/schema";
import { CACHE_TAGS } from "@/lib/contracts/cache-tags";
import { fail, failValidation, ok, type ActionResult } from "@/lib/contracts/result";
import {
  DeleteZoneInputSchema,
  ReorderZonesInputSchema,
  ZoneInputSchema,
  type ReorderZonesInput,
  type ZoneAdminDTO,
  type ZoneInput,
} from "@/lib/contracts/settings";
import { writeAudit } from "@/lib/server/audit";
import { requireStaff } from "@/lib/server/auth/dal";
import { guard } from "@/lib/server/auth/errors";
import { changedFields, invalidate, isUniqueViolation, orderCase } from "@/lib/server/catalogue/action-utils";
import { getDb } from "@/lib/server/db";
import { isInsideAlgiers, normalizeAliases } from "@/lib/server/zones/normalize";
import { toZoneAdminDTO } from "@/lib/server/zones/read";

/**
 * Delivery-zone mutations (`zones:write`). All invalidate the `zones` tag. Changing a fee or an ETA
 * never touches existing orders (they snapshot the fee at placement).
 */

const INVALID = "Certains champs sont incorrects. Vérifiez-les et réessayez.";
const comparable = (z: ZoneAdminDTO) => ({
  name: z.name,
  aliases: z.aliases,
  fee: z.fee,
  etaMin: z.etaMin,
  etaMax: z.etaMax,
  lat: z.lat,
  lng: z.lng,
  active: z.active,
});

/**
 * Creates or updates a zone. Aliases are normalised like the delivery estimator does (lowercase, no
 * accents, letters and spaces only) and must not already belong to another zone.
 */
export async function upsertZone(input: ZoneInput): Promise<ActionResult<ZoneAdminDTO>> {
  return guard(async () => {
    const actor = await requireStaff("zones:write");
    const parsed = ZoneInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const data = parsed.data;

    if (!isInsideAlgiers(data.lat, data.lng)) {
      return fail("VALIDATION", "Les coordonnées ne sont pas à Alger. Vérifiez la latitude et la longitude.", {
        lat: "Latitude hors d'Alger (attendu entre 36,45 et 37,05).",
        lng: "Longitude hors d'Alger (attendu entre 2,55 et 3,55).",
      });
    }
    const aliases = normalizeAliases(data.aliases);

    try {
      const outcome = await getDb().transaction(async (tx) => {
        const others = await tx
          .select({ id: deliveryZones.id, name: deliveryZones.name, aliases: deliveryZones.aliases })
          .from(deliveryZones)
          .where(ne(deliveryZones.id, data.id));
        for (const alias of aliases) {
          const owner = others.find((o) => o.aliases.includes(alias));
          if (owner) {
            return { failure: fail("VALIDATION", INVALID, { aliases: `« ${alias} » est déjà un alias de la zone ${owner.name}.` }) };
          }
        }

        const [current] = await tx.select().from(deliveryZones).where(eq(deliveryZones.id, data.id)).for("update");
        const values = {
          name: data.name,
          aliases,
          fee: data.fee,
          etaMin: data.etaMin,
          etaMax: data.etaMax,
          lat: data.lat,
          lng: data.lng,
          active: data.active,
        };
        let saved: typeof deliveryZones.$inferSelect;
        if (current) {
          [saved] = await tx.update(deliveryZones).set(values).where(eq(deliveryZones.id, data.id)).returning();
        } else {
          const [{ top }] = await tx.select({ top: max(deliveryZones.sort) }).from(deliveryZones);
          [saved] = await tx
            .insert(deliveryZones)
            .values({ id: data.id, ...values, sort: (top ?? -1) + 1 })
            .returning();
        }
        const dto = toZoneAdminDTO(saved);
        await writeAudit({
          actor,
          action: current ? "zone.update" : "zone.create",
          entity: "delivery_zone",
          entityId: saved.id,
          diff: current ? changedFields(comparable(toZoneAdminDTO(current)), comparable(dto)) : comparable(dto),
          tx,
        });
        return { failure: null, dto };
      });
      if (outcome.failure) return outcome.failure;

      invalidate([CACHE_TAGS.zones]);
      return ok(outcome.dto);
    } catch (error) {
      if (isUniqueViolation(error)) return fail("CONFLICT", "Cet identifiant de zone existe déjà.", { id: "Identifiant déjà utilisé." });
      throw error;
    }
  });
}

/**
 * Deletes a zone. A zone that past orders reference is only deactivated (`mode: "deactivated"`): its
 * id stays in those orders' history and it can be reactivated. Otherwise it is removed (`"deleted"`).
 * Accepts the id, or `{ id }`.
 */
export async function deleteZone(input: string | { id: string }): Promise<ActionResult<{ id: string; mode: "deleted" | "deactivated" }>> {
  return guard(async () => {
    const actor = await requireStaff("zones:write");
    const parsed = DeleteZoneInputSchema.safeParse(typeof input === "string" ? { id: input } : input);
    if (!parsed.success) return failValidation(parsed.error);
    const { id } = parsed.data;

    const outcome = await getDb().transaction(async (tx) => {
      const [current] = await tx.select().from(deliveryZones).where(eq(deliveryZones.id, id)).for("update");
      if (!current) return null;
      const [{ n: referenced }] = await tx.select({ n: count() }).from(orders).where(eq(orders.communeId, id));
      const mode = referenced > 0 ? ("deactivated" as const) : ("deleted" as const);
      if (mode === "deactivated") {
        await tx.update(deliveryZones).set({ active: false }).where(eq(deliveryZones.id, id));
      } else {
        await tx.delete(deliveryZones).where(eq(deliveryZones.id, id));
      }
      await writeAudit({
        actor,
        action: mode === "deleted" ? "zone.delete" : "zone.deactivate",
        entity: "delivery_zone",
        entityId: id,
        diff: { name: current.name, orders: referenced },
        tx,
      });
      return { id, mode };
    });
    if (!outcome) return fail("NOT_FOUND", "Cette zone n'existe plus. Actualisez la page.");

    invalidate([CACHE_TAGS.zones]);
    return ok(outcome);
  });
}

/** Display order of the zones: pass the ids in the new order (the full list). Also accepts `{ ids }`. */
export async function reorderZones(input: ReorderZonesInput | string[]): Promise<ActionResult<{ count: number }>> {
  return guard(async () => {
    const actor = await requireStaff("zones:write");
    const parsed = ReorderZonesInputSchema.safeParse(Array.isArray(input) ? { ids: input } : input);
    if (!parsed.success) return failValidation(parsed.error);
    const { ids } = parsed.data;
    if (new Set(ids).size !== ids.length) return fail("VALIDATION", "La liste contient une zone en double.");

    const done = await getDb().transaction(async (tx) => {
      const existing = await tx.select({ id: deliveryZones.id }).from(deliveryZones).where(inArray(deliveryZones.id, ids));
      if (existing.length !== ids.length) return false;
      await tx.update(deliveryZones).set({ sort: orderCase(deliveryZones.id, ids) }).where(inArray(deliveryZones.id, ids));
      await writeAudit({ actor, action: "zone.reorder", entity: "delivery_zone", diff: { count: ids.length }, tx });
      return true;
    });
    if (!done) return fail("NOT_FOUND", "Une des zones n'existe plus. Actualisez la page.");

    invalidate([CACHE_TAGS.zones]);
    return ok({ count: ids.length });
  });
}
