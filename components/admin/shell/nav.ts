import type { StaffRole } from "@/lib/contracts/enums";
import type { Permission } from "@/lib/contracts/permissions";

export interface NavItem {
  href: string;
  label: string;
  icon: string;
  /** Visible when the role holds ANY of these permissions. */
  anyOf: readonly Permission[];
  group: "service" | "catalogue" | "boutique" | "gestion";
  /** Label override for roles that only hold `catalogue:availability` (the kitchen). */
  availabilityLabel?: string;
  /** Screen built by ADMIN_OPS_UI (wave 5): the slot is reserved here, the pages live in their folders. */
  ops?: boolean;
}

export const NAV_GROUPS: Record<NavItem["group"], string> = {
  service: "Service",
  catalogue: "Catalogue",
  boutique: "Boutique",
  gestion: "Gestion",
};

/**
 * Every admin destination, in display order. Visibility is derived from `ROLE_PERMISSIONS` (via the
 * viewer's permission list), so changing the matrix changes the nav. Hidden UI is not security: each page
 * and Server Action authorizes again.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/admin", label: "Tableau de bord", icon: "monitoring", anyOf: ["reports:read"], group: "service" },
  { href: "/admin/commandes", label: "Commandes", icon: "receipt_long", anyOf: ["orders:read"], group: "service", ops: true },
  { href: "/admin/livraisons", label: "Livraisons", icon: "two_wheeler", anyOf: ["deliveries:own"], group: "service", ops: true },
  { href: "/admin/carte", label: "Carte", icon: "restaurant_menu", anyOf: ["catalogue:write", "catalogue:availability"], group: "catalogue", availabilityLabel: "Disponibilité des plats" },
  { href: "/admin/categories", label: "Catégories et labels", icon: "label", anyOf: ["catalogue:write"], group: "catalogue" },
  { href: "/admin/zones", label: "Zones de livraison", icon: "pin_drop", anyOf: ["zones:write"], group: "catalogue" },
  { href: "/admin/contenu", label: "Contenu de l'accueil", icon: "view_carousel", anyOf: ["content:write"], group: "boutique" },
  { href: "/admin/promos", label: "Codes promo", icon: "redeem", anyOf: ["promos:write"], group: "boutique" },
  { href: "/admin/reglages", label: "Réglages", icon: "settings", anyOf: ["settings:write"], group: "boutique" },
  { href: "/admin/clients", label: "Clients", icon: "group", anyOf: ["customers:read"], group: "gestion" },
  { href: "/admin/equipe", label: "Équipe", icon: "badge", anyOf: ["staff:manage"], group: "gestion" },
  { href: "/admin/journal", label: "Journal d'activité", icon: "history", anyOf: ["audit:read"], group: "gestion" },
];

export function navFor(permissions: readonly Permission[]): NavItem[] {
  return NAV_ITEMS.filter((item) => item.anyOf.some((p) => permissions.includes(p))).map((item) =>
    item.availabilityLabel && !permissions.includes("catalogue:write") ? { ...item, label: item.availabilityLabel } : item,
  );
}

/** Where each role lands after signing in. */
export function homeFor(role: StaffRole): string {
  return role === "courier" ? "/admin/livraisons" : role === "kitchen" ? "/admin/commandes" : "/admin";
}

/** The four destinations of the phone's bottom bar, in priority order, filtered by role. */
export const BOTTOM_BAR_PRIORITY = ["/admin", "/admin/commandes", "/admin/livraisons", "/admin/carte", "/admin/clients"] as const;

export function isActive(pathname: string, href: string): boolean {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}
