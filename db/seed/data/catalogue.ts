/** Categories and labels, copied from the mock `lib/data/catalog.ts`. Order = `sort`. */

export const CATEGORIES = [
  { id: "sandwiches", name: "Sandwiches & Matlouh", short: "Matlouh", icon: "lunch_dining" },
  { id: "entrees", name: "Entrées & Boureks", short: "Entrées", icon: "set_meal" },
  { id: "plats", name: "Plats de Terroir", short: "Terroir", icon: "soup_kitchen" },
  { id: "douceurs", name: "Douceurs & Pâtisseries", short: "Pâtisserie", icon: "bakery_dining" },
  { id: "boissons", name: "Cherbet & Boissons", short: "Boissons", icon: "local_cafe" },
] as const;

/**
 * `tone` replaces the mock's Tailwind `dot` class:
 * bg-secondary → secondary · bg-primary → primary · bg-surface-tint → tint ·
 * bg-secondary-fixed-dim → secondary-dim · bg-tertiary-container → tertiary · star icon → signature.
 */
export const LABELS = [
  { id: "terroir", name: "Terroir Algérien", tone: "secondary" },
  { id: "halal", name: "100% Halal Certifié", tone: "primary" },
  { id: "vegetarien", name: "Végétarien", tone: "tint" },
  { id: "sans-gluten", name: "Sans Gluten", tone: "secondary-dim" },
  { id: "epice-doux", name: "Épicé Doux", tone: "tertiary" },
  { id: "signature", name: "Recette Signature", tone: "signature", icon: "star" },
] as const;
