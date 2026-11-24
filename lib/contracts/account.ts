import { z } from "zod";
import { ADDRESS_ICONS, CHANGE_PREFERENCES, type AddressIcon, type ChangePreference } from "./enums";
import { emailSchema, looseText, passwordSchema, phoneSchema, slugSchema, text, uuidSchema } from "./primitives";

export { ADDRESS_ICONS, CHANGE_PREFERENCES, type AddressIcon, type ChangePreference };

export const CHANGE_PREFERENCE_LABEL: Record<ChangePreference, string> = {
  exact: "Je fais l'appoint",
  "2000": "Monnaie sur 2 000 DA",
  "1000": "Monnaie sur 1 000 DA",
  "5000": "Monnaie sur 5 000 DA",
};

// ------------------------------------------------------------------ DTOs

export interface AddressDTO {
  id: string;
  label: string;
  /** Delivery zone id. */
  zoneId: string;
  zoneName: string;
  street: string;
  building: string;
  instructions: string;
  icon: AddressIcon;
  isDefault: boolean;
}

export type AuthProvider = "credential" | "google" | "facebook";

export interface CustomerProfileDTO {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  /** 9 national digits, null for a social sign-up that has not given one yet. */
  phone: string | null;
  changePreference: ChangePreference;
  /** Epoch ms. */
  memberSince: number;
  /** Linked sign-in methods (a social account has no password to change). */
  providers: AuthProvider[];
  addresses: AddressDTO[];
  defaultAddressId: string | null;
}

// ------------------------------------------------------------------ Inputs

/**
 * Sign-up (`signUpCustomer`). The server requires `turnstileToken` (anti-bot) and rejects the call
 * without it; it is optional here only so the schema also validates server-side seeding/tests.
 */
export const SignupInputSchema = z.object({
  firstName: text("Prénom", 60),
  lastName: text("Nom", 60),
  phone: phoneSchema,
  email: emailSchema,
  password: passwordSchema,
  consent: z.literal(true, { error: "Vous devez accepter la politique de confidentialité pour créer un compte." }),
  /** Where to send the customer after sign-up (`?next=`); the server only accepts internal paths. */
  next: z.string().max(300).optional(),
  turnstileToken: z.string().min(1).max(4096).optional(),
});
export type SignupInput = z.input<typeof SignupInputSchema>;

/** Partial update: send only the fields that change (at least one). Email is the login and is not editable. */
export const ProfileInputSchema = z
  .object({
    firstName: text("Prénom", 60).optional(),
    lastName: text("Nom", 60).optional(),
    phone: phoneSchema.optional(),
    changePreference: z.enum(CHANGE_PREFERENCES).optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "Aucune modification à enregistrer." });
export type ProfileInput = z.input<typeof ProfileInputSchema>;

/** Create (no `id`) or update (with `id`) a saved address. */
export const AddressInputSchema = z.object({
  id: uuidSchema.optional(),
  label: text("Nom de l'adresse", 40),
  zoneId: slugSchema,
  street: text("Rue", 120, 3),
  building: looseText("Bâtiment / étage", 120),
  instructions: looseText("Instructions", 200),
  icon: z.enum(ADDRESS_ICONS).default("home"),
  makeDefault: z.boolean().default(false),
});
export type AddressInput = z.input<typeof AddressInputSchema>;

export const AddressIdInputSchema = z.object({ id: uuidSchema });

export const ToggleFavoriteInputSchema = z.object({ slug: slugSchema });

/** Slugs of the guest's local favourites, merged right after sign-in. */
export const MergeFavoritesInputSchema = z.array(slugSchema).max(100);
