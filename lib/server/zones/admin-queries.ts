import "server-only";
import type { ZoneAdminDTO } from "@/lib/contracts/settings";
import { requireStaff } from "../auth/dal";
import { loadAllZones } from "./read";

/** Every zone, inactive ones included, with `active` and `sort`. Never cached. `zones:write` (throws `AuthError` otherwise). */
export async function getAdminZones(): Promise<ZoneAdminDTO[]> {
  await requireStaff("zones:write");
  return loadAllZones();
}
