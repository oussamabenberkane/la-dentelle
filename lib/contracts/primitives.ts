import { z } from "zod";
import { isValidAlgerianMobile, isValidEmail, normalizePhone } from "@/lib/format";

/**
 * Shared zod building blocks. Messages are user-facing French.
 * Convention: `XxxInput` types are `z.input<typeof XxxInputSchema>` (what a client sends);
 * the server parses with the schema and works with the parsed (output) value.
 */

/** Max quantity of one product in a cart / order line (was `lib/store/actions.ts`). */
export const MAX_QUANTITY = 20;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_HINT = "8 caractères minimum, dont au moins un chiffre.";

/** Algerian mobile; output is the 9 national digits ("550489211"). */
export const phoneSchema = z
  .string({ error: "Indiquez votre numéro de mobile." })
  .trim()
  .refine(isValidAlgerianMobile, "Numéro de mobile invalide (ex. 550 12 34 56).")
  .transform(normalizePhone);

/** Restaurant phone lines (landline or mobile), free format. */
export const displayPhoneSchema = z
  .string()
  .trim()
  .min(6, "Numéro de téléphone trop court.")
  .max(30, "Numéro de téléphone trop long.")
  .regex(/^[0-9+()\-.\s]+$/, "Utilisez uniquement des chiffres, espaces, +, ( ) et -.");

/** Lowercased, trimmed email. */
export const emailSchema = z
  .string({ error: "Indiquez votre adresse email." })
  .trim()
  .toLowerCase()
  .max(254, "Adresse email trop longue.")
  .refine(isValidEmail, "Adresse email invalide.");

/** Optional email where the form may send an empty string. Output: string | undefined. */
export const optionalEmailSchema = z
  .union([z.literal(""), emailSchema])
  .optional()
  .transform((v) => (v ? v : undefined));

/** Signup / reset rule carried over from the mock: ≥ 8 characters and at least one digit. */
export const passwordSchema = z
  .string({ error: "Choisissez un mot de passe." })
  .min(PASSWORD_MIN_LENGTH, PASSWORD_HINT)
  .max(128, "Mot de passe trop long (128 caractères maximum).")
  .regex(/\d/, PASSWORD_HINT);

/** Required trimmed text. */
export const text = (label: string, max: number, min = 1) =>
  z
    .string({ error: `${label} requis.` })
    .trim()
    .min(min, min <= 1 ? `${label} requis.` : `${label} : ${min} caractères minimum.`)
    .max(max, `${label} : ${max} caractères maximum.`);

/** Optional text; an empty string becomes null. Output: string | null. */
export const nullableText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} : ${max} caractères maximum.`)
    .nullish()
    .transform((v) => (v ? v : null));

/** Text that may be empty (instructions, building). Output: string (default ""). */
export const looseText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} : ${max} caractères maximum.`)
    .default("");

export const slugSchema = z
  .string({ error: "Identifiant requis." })
  .trim()
  .min(1, "Identifiant requis.")
  .max(80, "Identifiant trop long.")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Utilisez des minuscules, des chiffres et des tirets.");

export const uuidSchema = z.uuid("Identifiant invalide.");

/** `LD-84920` */
export const orderIdSchema = z
  .string({ error: "Numéro de commande requis." })
  .trim()
  .toUpperCase()
  .regex(/^LD-\d{5}$/, "Numéro de commande invalide.");

/** Whole dinars. */
export const dinarsSchema = z.number({ error: "Montant invalide." }).int("Montant invalide.").min(0, "Montant invalide.").max(10_000_000, "Montant trop élevé.");

export const quantitySchema = z
  .number({ error: "Quantité invalide." })
  .int("Quantité invalide.")
  .min(1, "Quantité invalide.")
  .max(MAX_QUANTITY, `Maximum ${MAX_QUANTITY} par article.`);

/** Internal path (`/menu`) or https URL (Vercel Blob, external). */
export const hrefSchema = z
  .string({ error: "Lien requis." })
  .trim()
  .min(1, "Lien requis.")
  .max(500, "Lien trop long.")
  .refine((v) => (v.startsWith("/") && !v.startsWith("//")) || /^https:\/\/\S+$/.test(v), "Lien invalide (chemin interne ou https).");

/** Image path (`/images/...`) or Vercel Blob / https URL. */
export const imageSrcSchema = hrefSchema;

/** Material Symbols glyph name. */
export const iconNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[a-z0-9_]+$/, "Nom d'icône invalide.");

export const latSchema = z.number().min(-90).max(90);
export const lngSchema = z.number().min(-180).max(180);

/** `YYYY-MM-DD` (calendar date, Algiers). */
export const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide.")
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
  }, "Date invalide.");

/** `HH:MM`, 24 h. */
export const timeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure invalide (HH:MM).");

export const reasonSchema = text("Motif", 200, 3);
