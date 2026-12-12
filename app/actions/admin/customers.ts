"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { customerNotes, user } from "@/db/schema";
import { SaveCustomerNoteInputSchema, type SaveCustomerNoteInput } from "@/lib/contracts/customers";
import { fail, failValidation, ok, type ActionResult } from "@/lib/contracts/result";
import { writeAudit } from "@/lib/server/audit";
import { requireStaff } from "@/lib/server/auth/dal";
import { guard } from "@/lib/server/auth/errors";
import { getDb } from "@/lib/server/db";

/**
 * Private note on a customer (`customers:write`, admins only). One note per customer; saving an
 * empty text removes it. The audit entry records that the note changed, never its text.
 */
export async function saveCustomerNote(input: SaveCustomerNoteInput): Promise<ActionResult<{ saved: boolean }>> {
  return guard(async () => {
    const actor = await requireStaff("customers:write");
    const parsed = SaveCustomerNoteInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const { userId, body } = parsed.data;

    const done = await getDb().transaction(async (tx) => {
      const [target] = await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).limit(1);
      if (!target) return false;
      if (body === "") {
        await tx.delete(customerNotes).where(eq(customerNotes.userId, userId));
      } else {
        await tx
          .insert(customerNotes)
          .values({ userId, body, updatedBy: actor.staff.id })
          .onConflictDoUpdate({ target: customerNotes.userId, set: { body, updatedBy: actor.staff.id, updatedAt: new Date() } });
      }
      await writeAudit({
        actor,
        action: body === "" ? "customer.note.remove" : "customer.note.save",
        entity: "customer",
        entityId: userId,
        diff: { length: body.length },
        tx,
      });
      return true;
    });

    if (!done) return fail("NOT_FOUND", "Client introuvable.");
    refresh();
    return ok({ saved: body !== "" });
  });
}
