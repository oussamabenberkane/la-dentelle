"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { customerContacts, customerNotes, user } from "@/db/schema";
import {
  LogCustomerContactInputSchema,
  RemoveCustomerContactInputSchema,
  SaveCustomerNoteInputSchema,
  type LogCustomerContactInput,
  type RemoveCustomerContactInput,
  type SaveCustomerNoteInput,
} from "@/lib/contracts/customers";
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

/**
 * Record that staff reached out to a customer (`customers:write`). Lets the team see who was already
 * contacted so nobody is chased twice. The audit entry keeps the channel, never the note text.
 */
export async function logCustomerContact(input: LogCustomerContactInput): Promise<ActionResult<{ id: string }>> {
  return guard(async () => {
    const actor = await requireStaff("customers:write");
    const parsed = LogCustomerContactInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const { userId, channel, note } = parsed.data;

    const id = await getDb().transaction(async (tx) => {
      const [target] = await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).limit(1);
      if (!target) return null;
      const [row] = await tx.insert(customerContacts).values({ userId, channel, note, contactedBy: actor.staff.id }).returning({ id: customerContacts.id });
      await writeAudit({ actor, action: "customer.contact.log", entity: "customer", entityId: userId, diff: { channel, hasNote: note !== null }, tx });
      return row.id;
    });

    if (!id) return fail("NOT_FOUND", "Client introuvable.");
    refresh();
    return ok({ id });
  });
}

/** Remove an entry logged by mistake (`customers:write`). */
export async function removeCustomerContact(input: RemoveCustomerContactInput): Promise<ActionResult<{ removed: boolean }>> {
  return guard(async () => {
    const actor = await requireStaff("customers:write");
    const parsed = RemoveCustomerContactInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);

    const removed = await getDb().transaction(async (tx) => {
      const [row] = await tx.delete(customerContacts).where(and(eq(customerContacts.id, parsed.data.id))).returning({ userId: customerContacts.userId, channel: customerContacts.channel });
      if (!row) return false;
      await writeAudit({ actor, action: "customer.contact.remove", entity: "customer", entityId: row.userId, diff: { channel: row.channel }, tx });
      return true;
    });

    if (!removed) return fail("NOT_FOUND", "Ce contact n'existe plus.");
    refresh();
    return ok({ removed: true });
  });
}
