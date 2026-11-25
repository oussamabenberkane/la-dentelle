"use server";

import { and, eq, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { staffMembers } from "@/db/schema";
import { fail, failValidation, ok, type ActionResult } from "@/lib/contracts/result";
import {
  InviteStaffInputSchema,
  SetStaffActiveInputSchema,
  UpdateStaffRoleInputSchema,
  type InviteStaffInput,
  type SetStaffActiveInput,
  type StaffMemberDTO,
  type UpdateStaffRoleInput,
} from "@/lib/contracts/staff";
import { toStaffDTO } from "@/lib/server/account/staff-queries";
import { writeAudit } from "@/lib/server/audit";
import { requireStaff } from "@/lib/server/auth/dal";
import { guard } from "@/lib/server/auth/errors";
import { getDb, type Tx } from "@/lib/server/db";
import { env } from "@/lib/server/env";

/**
 * Staff management (`staff:manage`, owner only). Staff sign in with Google: inviting someone adds
 * their email to the allowlist; the row is linked to their account at their first sign-in.
 * Every change writes the audit log in the same transaction.
 */

const LAST_OWNER =
  "Il doit rester au moins un propriétaire actif. Nommez d'abord un autre propriétaire.";

async function ownerEmail(): Promise<string | null> {
  try {
    return env.OWNER_EMAIL?.trim().toLowerCase() ?? null;
  } catch {
    return null;
  }
}

/** Locks the active owners and returns how many remain active (serialises concurrent demotions). */
async function lockedActiveOwnerIds(tx: Tx): Promise<string[]> {
  const rows = await tx.execute<{ id: string }>(
    sql`select id from ${staffMembers} where role = 'owner' and active = true for update`,
  );
  return rows.rows.map((r) => r.id);
}

export async function inviteStaff(input: InviteStaffInput): Promise<ActionResult<StaffMemberDTO>> {
  return guard(async () => {
    const actor = await requireStaff("staff:manage");
    const parsed = InviteStaffInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const data = parsed.data;

    const created = await getDb().transaction(async (tx) => {
      const [existing] = await tx.select({ id: staffMembers.id }).from(staffMembers).where(eq(staffMembers.email, data.email)).limit(1);
      if (existing) return null;
      const [row] = await tx
        .insert(staffMembers)
        .values({
          email: data.email,
          role: data.role,
          displayName: data.displayName,
          phone: data.phone,
          vehicle: data.role === "courier" ? data.vehicle : null,
          invitedBy: actor.staff.id,
        })
        .returning();
      await writeAudit({
        actor,
        action: "staff.invite",
        entity: "staff_member",
        entityId: row.id,
        diff: { email: row.email, role: row.role },
        tx,
      });
      return row;
    });

    if (!created) {
      return fail("CONFLICT", "Cette adresse fait déjà partie de l'équipe (active ou non). Modifiez sa fiche plutôt que de la réinviter.", {
        email: "Cette adresse est déjà dans la liste de l'équipe.",
      });
    }
    refresh();
    return ok(toStaffDTO(created));
  });
}

export async function updateStaffRole(input: UpdateStaffRoleInput): Promise<ActionResult<StaffMemberDTO>> {
  return guard(async () => {
    const actor = await requireStaff("staff:manage");
    const parsed = UpdateStaffRoleInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const { id, role } = parsed.data;
    const bootstrap = await ownerEmail();

    const outcome = await getDb().transaction(async (tx) => {
      const owners = await lockedActiveOwnerIds(tx);
      const [target] = await tx.select().from(staffMembers).where(eq(staffMembers.id, id)).limit(1);
      if (!target) return { row: null, failure: fail("NOT_FOUND", "Membre introuvable.") };
      if (target.role === role) return { row: target, failure: null };
      if (target.role === "owner") {
        if (bootstrap && target.email === bootstrap) {
          return { row: null, failure: fail("CONFLICT", "Ce compte est le propriétaire principal (défini par l'hébergeur) : son rôle ne peut pas changer ici.") };
        }
        if (target.active && owners.length <= 1) return { row: null, failure: fail("CONFLICT", LAST_OWNER) };
      }
      const [row] = await tx
        .update(staffMembers)
        .set({ role, vehicle: role === "courier" ? target.vehicle : null })
        .where(eq(staffMembers.id, id))
        .returning();
      await writeAudit({
        actor,
        action: "staff.role",
        entity: "staff_member",
        entityId: id,
        diff: { email: target.email, from: target.role, to: role },
        tx,
      });
      return { row, failure: null };
    });

    if (outcome.failure) return outcome.failure;
    refresh();
    return ok(toStaffDTO(outcome.row));
  });
}

export async function setStaffActive(input: SetStaffActiveInput): Promise<ActionResult<StaffMemberDTO>> {
  return guard(async () => {
    const actor = await requireStaff("staff:manage");
    const parsed = SetStaffActiveInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const { id, active } = parsed.data;
    const bootstrap = await ownerEmail();

    const outcome = await getDb().transaction(async (tx) => {
      const owners = await lockedActiveOwnerIds(tx);
      const [target] = await tx.select().from(staffMembers).where(eq(staffMembers.id, id)).limit(1);
      if (!target) return { row: null, failure: fail("NOT_FOUND", "Membre introuvable.") };
      if (target.active === active) return { row: target, failure: null };
      if (!active && target.role === "owner") {
        if (bootstrap && target.email === bootstrap) {
          return { row: null, failure: fail("CONFLICT", "Ce compte est le propriétaire principal (défini par l'hébergeur) : il ne peut pas être désactivé ici.") };
        }
        if (owners.length <= 1) return { row: null, failure: fail("CONFLICT", LAST_OWNER) };
      }
      const [row] = await tx
        .update(staffMembers)
        .set({ active })
        .where(and(eq(staffMembers.id, id)))
        .returning();
      await writeAudit({
        actor,
        action: active ? "staff.activate" : "staff.deactivate",
        entity: "staff_member",
        entityId: id,
        diff: { email: target.email, role: target.role, active },
        tx,
      });
      return { row, failure: null };
    });

    if (outcome.failure) return outcome.failure;
    refresh();
    return ok(toStaffDTO(outcome.row));
  });
}
