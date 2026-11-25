import "server-only";
import { asc, sql } from "drizzle-orm";
import { staffMembers } from "@/db/schema";
import type { StaffMemberDTO } from "@/lib/contracts/staff";
import { requireStaff } from "../auth/dal";
import { getDb } from "../db";

type StaffRow = typeof staffMembers.$inferSelect;

export function toStaffDTO(row: StaffRow): StaffMemberDTO {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    active: row.active,
    displayName: row.displayName,
    phone: row.phone,
    vehicle: row.vehicle,
    linked: row.userId !== null,
    invitedBy: row.invitedBy,
    createdAt: row.createdAt.getTime(),
  };
}

/** The whole allowlist (`staff:manage`): active first, then by role and name. Throws `AuthError`. */
export async function listStaff(): Promise<StaffMemberDTO[]> {
  await requireStaff("staff:manage");
  const rows = await getDb()
    .select()
    .from(staffMembers)
    .orderBy(
      sql`${staffMembers.active} desc`,
      sql`array_position(array['owner','manager','kitchen','courier'], ${staffMembers.role}::text)`,
      asc(staffMembers.displayName),
    );
  return rows.map(toStaffDTO);
}
