import { z } from "zod";
import { STAFF_ROLES, type StaffRole } from "./enums";
import { displayPhoneSchema, emailSchema, nullableText, text, uuidSchema } from "./primitives";

export { STAFF_ROLES, type StaffRole };

export const STAFF_ROLE_LABEL: Record<StaffRole, string> = {
  owner: "Propriétaire",
  manager: "Gérant",
  kitchen: "Cuisine",
  courier: "Livreur",
};

// ------------------------------------------------------------------ DTOs

export interface StaffMemberDTO {
  id: string;
  email: string;
  role: StaffRole;
  active: boolean;
  displayName: string;
  phone: string | null;
  vehicle: string | null;
  /** True once the person has signed in at least once. */
  linked: boolean;
  invitedBy: string | null;
  createdAt: number;
}

/** What the board needs to assign a courier. */
export interface CourierOptionDTO {
  id: string;
  displayName: string;
  vehicle: string | null;
  /** Orders currently assigned and not delivered. */
  activeOrders: number;
}

// ------------------------------------------------------------------ Inputs (staff:manage)

export const InviteStaffInputSchema = z.object({
  email: emailSchema,
  role: z.enum(STAFF_ROLES),
  displayName: text("Nom affiché", 60, 2),
  phone: displayPhoneSchema.nullish().transform((v) => v ?? null),
  vehicle: nullableText("Véhicule", 60),
});
export type InviteStaffInput = z.input<typeof InviteStaffInputSchema>;

export const UpdateStaffRoleInputSchema = z.object({ id: uuidSchema, role: z.enum(STAFF_ROLES) });
export type UpdateStaffRoleInput = z.input<typeof UpdateStaffRoleInputSchema>;

export const SetStaffActiveInputSchema = z.object({ id: uuidSchema, active: z.boolean() });
export type SetStaffActiveInput = z.input<typeof SetStaffActiveInputSchema>;
