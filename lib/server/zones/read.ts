import "server-only";
import { asc, eq } from "drizzle-orm";
import { deliveryZones } from "@/db/schema";
import type { ZoneAdminDTO, ZoneDTO } from "@/lib/contracts/settings";
import { getDb } from "../db";

/** Uncached zone builders (cached storefront read: `queries.ts`; back office: `admin-queries.ts`). */

type ZoneRow = typeof deliveryZones.$inferSelect;

export const toZoneDTO = (z: ZoneRow): ZoneDTO => ({
  id: z.id,
  name: z.name,
  aliases: z.aliases,
  fee: z.fee,
  etaMin: z.etaMin,
  etaMax: z.etaMax,
  lat: z.lat,
  lng: z.lng,
});

export const toZoneAdminDTO = (z: ZoneRow): ZoneAdminDTO => ({ ...toZoneDTO(z), active: z.active, sort: z.sort });

/** Active zones in display order. */
export async function loadActiveZones(): Promise<ZoneDTO[]> {
  const rows = await getDb()
    .select()
    .from(deliveryZones)
    .where(eq(deliveryZones.active, true))
    .orderBy(asc(deliveryZones.sort), asc(deliveryZones.name));
  return rows.map(toZoneDTO);
}

/** Every zone (inactive too) in display order. */
export async function loadAllZones(): Promise<ZoneAdminDTO[]> {
  const rows = await getDb().select().from(deliveryZones).orderBy(asc(deliveryZones.sort), asc(deliveryZones.name));
  return rows.map(toZoneAdminDTO);
}
