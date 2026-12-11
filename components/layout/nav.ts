/** The only three destinations of the storefront, on every screen size. */
export const NAV = [
  { href: "/", label: "Accueil", icon: "home", match: (p: string) => p === "/" },
  { href: "/menu", label: "La carte", icon: "restaurant_menu", match: (p: string) => p === "/menu" || p.startsWith("/menu/") },
  { href: "/suivi", label: "Suivi", icon: "local_shipping", match: (p: string) => p.startsWith("/suivi") },
];

/** Login link that brings the user back to the page they were on. */
export const loginHref = (pathname: string) =>
  pathname === "/" || pathname.startsWith("/connexion") ? "/connexion" : `/connexion?next=${encodeURIComponent(pathname)}`;

interface MobileRoute {
  /** Page title shown in the mobile top bar; empty = brand name. */
  title: string;
  back?: string;
  /** hide floating pill tab bar (pages with their own sticky CTA) */
  hideTabBar?: boolean;
  /** show floating cart pill */
  cartPill?: boolean;
}

export function mobileRoute(pathname: string): MobileRoute {
  if (pathname === "/") return { title: "", cartPill: true };
  if (pathname === "/menu") return { title: "La carte", cartPill: true };
  if (pathname.startsWith("/menu/")) return { title: "", back: "/menu", hideTabBar: true };
  if (pathname === "/panier") return { title: "Panier", back: "/menu", hideTabBar: true };
  if (pathname.startsWith("/commande/confirmation")) return { title: "Confirmation", hideTabBar: true };
  if (pathname.startsWith("/commande")) return { title: "Commande", back: "/panier", hideTabBar: true };
  if (pathname === "/compte/commandes") return { title: "Mes commandes", back: "/compte" };
  if (pathname.startsWith("/compte")) return { title: "Mon compte", back: "/" };
  if (pathname.startsWith("/suivi")) return { title: "Suivi" };
  if (pathname.startsWith("/confidentialite")) return { title: "Confidentialité", back: "/" };
  return { title: "" };
}
