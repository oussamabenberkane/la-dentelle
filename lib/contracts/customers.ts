import { z } from "zod";

/**
 * Client-safe customer contract for the back office: segments (derived, never stored), the sort and
 * filter vocabulary of the list, and the private-note input. The segments are a reading aid for staff.
 */

/** A customer who signed up in the last 30 days is "new". */
export const NEW_DAYS = 30;
/** No order for this many days after at least one order: worth a message. */
export const LAPSED_DAYS = 45;
/** Orders from which a customer counts as a regular. */
export const LOYAL_ORDERS = 3;

/** After a win-back contact, leave the customer alone for this many days before listing them again. */
export const CONTACT_COOLDOWN_DAYS = 14;

export const CUSTOMER_SEGMENTS = ["never", "lapsed", "loyal", "new", "active"] as const;
export type CustomerSegment = (typeof CUSTOMER_SEGMENTS)[number];

/** Label (French key), badge tone and icon. Colour is always paired with the word and an icon. */
export const SEGMENT_STYLE: Record<CustomerSegment, { label: string; icon: string; tone: "neutral" | "primary" | "attention" | "culinary" | "success" }> = {
  never: { label: "Jamais commandé", icon: "schedule", tone: "neutral" },
  lapsed: { label: "À relancer", icon: "history", tone: "attention" },
  loyal: { label: "Fidèle", icon: "workspace_premium", tone: "success" },
  new: { label: "Nouveau", icon: "person_add", tone: "primary" },
  active: { label: "Actif", icon: "check_circle", tone: "neutral" },
};

const DAY = 86_400_000;

export function daysBetween(from: number, now: number): number {
  return Math.max(0, Math.floor((now - from) / DAY));
}

/** Precedence: someone to win back matters more than someone who is simply loyal or new. */
export function customerSegment(c: { orderCount: number; lastOrderAt: number | null; memberSince: number }, now: number): CustomerSegment {
  if (c.orderCount === 0 || c.lastOrderAt === null) return "never";
  if (daysBetween(c.lastOrderAt, now) >= LAPSED_DAYS) return "lapsed";
  if (c.orderCount >= LOYAL_ORDERS) return "loyal";
  if (daysBetween(c.memberSince, now) < NEW_DAYS) return "new";
  return "active";
}

export const CUSTOMER_SORTS = ["recent", "spent", "orders", "joined"] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number];
export const CUSTOMER_SORT_LABEL: Record<CustomerSort, string> = {
  recent: "Dernière commande",
  spent: "Montant livré",
  orders: "Commandes",
  joined: "Inscription",
};

export function parseCustomerSort(value: string | undefined): CustomerSort {
  return (CUSTOMER_SORTS as readonly string[]).includes(value ?? "") ? (value as CustomerSort) : "recent";
}

/** Phone digits for a WhatsApp link: national number (9 digits) with the Algerian country code. */
export function whatsappHref(national: string, text?: string): string {
  const base = `https://wa.me/213${national.replace(/\D/g, "").replace(/^0/, "")}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

// ------------------------------------------------------------------ Private note (customers:write)

export const CUSTOMER_NOTE_MAX = 500;

export const SaveCustomerNoteInputSchema = z.object({
  userId: z.string().trim().min(1).max(64),
  /** Empty removes the note. */
  body: z.string().trim().max(CUSTOMER_NOTE_MAX, `500 caractères au maximum.`),
});
export type SaveCustomerNoteInput = z.input<typeof SaveCustomerNoteInputSchema>;

// ------------------------------------------------------------------ Contact log (customers:write)

export const CONTACT_CHANNELS = ["call", "whatsapp", "email"] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];
export const CONTACT_CHANNEL_LABEL: Record<ContactChannel, string> = { call: "Appel", whatsapp: "WhatsApp", email: "Email" };
export const CONTACT_NOTE_MAX = 200;

export const LogCustomerContactInputSchema = z.object({
  userId: z.string().trim().min(1).max(64),
  channel: z.enum(CONTACT_CHANNELS),
  note: z
    .string()
    .trim()
    .max(CONTACT_NOTE_MAX, "200 caractères au maximum.")
    .nullish()
    .transform((v) => v || null),
});
export type LogCustomerContactInput = z.input<typeof LogCustomerContactInputSchema>;

export const RemoveCustomerContactInputSchema = z.object({ id: z.uuid() });
export type RemoveCustomerContactInput = z.input<typeof RemoveCustomerContactInputSchema>;
