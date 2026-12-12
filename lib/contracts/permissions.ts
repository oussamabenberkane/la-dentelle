import type { StaffRole } from "./enums";

/**
 * Permission matrix. Client-safe: the admin UI imports it to hide what a role
 * cannot do. It is NOT the security boundary: the server re-checks with `requireStaff(permission)`.
 */
export const PERMISSIONS = [
  "orders:read",
  "orders:accept",
  "orders:kitchen",
  "orders:assign",
  "orders:cancel",
  /** Courier work on the orders assigned to them (an admin may override). */
  "deliveries:own",
  "catalogue:availability",
  "catalogue:write",
  "content:write",
  "settings:write",
  "customers:read",
  /** Private staff notes on a customer. */
  "customers:write",
  "reports:read",
  "exports:read",
  "staff:manage",
  "audit:read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<StaffRole, readonly Permission[]> = {
  admin: PERMISSIONS,
  courier: ["deliveries:own"],
};

export function roleCan(role: StaffRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function permissionsOf(role: StaffRole): Permission[] {
  return [...ROLE_PERMISSIONS[role]];
}
