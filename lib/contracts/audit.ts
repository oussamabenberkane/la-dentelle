import { ORDER_STATUS_SHORT, type OrderStatus } from "./order-status";

/** Presentation of the audit trail: plain-French names for the technical action codes. Client-safe. */

export type AuditTone = "primary" | "neutral" | "danger";

export interface AuditKind {
  label: string;
  icon: string;
  tone: AuditTone;
}

/** Filter groups: one choice in the "Type" select covers one or more `entity` values. */
export const AUDIT_GROUPS = [
  { id: "order", label: "Commandes", icon: "receipt_long", entities: ["order"] },
  { id: "catalogue", label: "Carte", icon: "restaurant_menu", entities: ["product", "category", "label"] },
  { id: "content", label: "Contenu", icon: "campaign", entities: ["hero_slides", "home_sections", "promo_ribbon"] },
  { id: "settings", label: "Réglages", icon: "settings", entities: ["settings", "opening_hours", "closure"] },
  { id: "team", label: "Équipe", icon: "group", entities: ["staff_member"] },
  { id: "customer", label: "Clients", icon: "person", entities: ["customer"] },
  { id: "export", label: "Exports", icon: "download", entities: ["export"] },
] as const;

export type AuditGroupId = (typeof AUDIT_GROUPS)[number]["id"];

export const isAuditGroup = (v: string | undefined): v is AuditGroupId => AUDIT_GROUPS.some((g) => g.id === v);

export const auditGroupOf = (entity: string) => AUDIT_GROUPS.find((g) => (g.entities as readonly string[]).includes(entity));

const A = (label: string, icon: string, tone: AuditTone = "neutral"): AuditKind => ({ label, icon, tone });

const KINDS: Record<string, AuditKind> = {
  "order.accept": A("Commande confirmée", "check_circle", "primary"),
  "order.refuse": A("Commande refusée", "block", "danger"),
  "order.prepare": A("Commande en cuisine", "skillet"),
  "order.ready": A("Commande prête", "room_service"),
  "order.pickup": A("Commande en livraison", "local_shipping"),
  "order.deliver": A("Commande livrée", "done_all", "primary"),
  "order.cancel": A("Commande annulée", "cancel", "danger"),
  "order.transition": A("Statut de commande modifié", "swap_vert"),
  "order.assign": A("Livreur assigné", "person", "primary"),
  "order.unassign": A("Livreur retiré", "person", "danger"),
  "product.create": A("Produit ajouté", "add", "primary"),
  "product.update": A("Produit modifié", "edit"),
  "product.availability": A("Disponibilité modifiée", "inventory_2"),
  "product.archive": A("Produit archivé", "delete", "danger"),
  "product.restore": A("Produit restauré", "restore_from_trash", "primary"),
  "product.reorder": A("Produits réordonnés", "swap_vert"),
  "category.create": A("Catégorie ajoutée", "add", "primary"),
  "category.update": A("Catégorie modifiée", "edit"),
  "category.delete": A("Catégorie supprimée", "delete", "danger"),
  "category.reorder": A("Catégories réordonnées", "swap_vert"),
  "label.create": A("Étiquette ajoutée", "add", "primary"),
  "label.update": A("Étiquette modifiée", "edit"),
  "label.delete": A("Étiquette supprimée", "delete", "danger"),
  "content.hero": A("Bannière d'accueil modifiée", "edit"),
  "content.sections": A("Sections d'accueil modifiées", "edit"),
  "content.ribbon": A("Bandeau promo modifié", "campaign"),
  "settings.restaurant": A("Infos du restaurant modifiées", "storefront"),
  "settings.delivery": A("Livraison modifiée", "local_shipping"),
  "settings.weekend": A("Week-end modifié", "calendar_month"),
  "settings.hours": A("Horaires modifiés", "schedule"),
  "settings.closure.add": A("Fermeture ajoutée", "event_busy"),
  "settings.closure.remove": A("Fermeture retirée", "event_busy", "danger"),
  "settings.open": A("Restaurant ouvert", "play_arrow", "primary"),
  "settings.close": A("Restaurant fermé", "pause_circle", "danger"),
  "settings.pause": A("Commandes en pause", "pause_circle", "danger"),
  "settings.resume": A("Commandes reprises", "play_arrow", "primary"),
  "staff.invite": A("Membre invité", "person_add", "primary"),
  "staff.role": A("Rôle modifié", "badge"),
  "staff.activate": A("Accès activé", "check_circle", "primary"),
  "staff.deactivate": A("Accès désactivé", "block", "danger"),
  "customer.note.save": A("Note client enregistrée", "edit"),
  "customer.note.remove": A("Note client supprimée", "delete", "danger"),
  "customer.contact.log": A("Contact client enregistré", "call"),
  "customer.contact.remove": A("Contact client supprimé", "delete", "danger"),
  "staff.availability": A("Disponibilité du livreur modifiée", "two_wheeler"),
  "staff.profile": A("Profil modifié", "badge"),
};

const EXPORT_NAME: Record<string, string> = { orders: "des commandes", customers: "des clients", products: "des produits" };

export function auditKind(action: string): AuditKind {
  const known = KINDS[action];
  if (known) return known;
  if (action.startsWith("export.")) {
    const kind = action.slice(7);
    return A(`Export ${EXPORT_NAME[kind] ?? kind}`, "download");
  }
  const human = action.replace(/[._]/g, " ");
  return A(human.charAt(0).toUpperCase() + human.slice(1), "history");
}

const FIELD: Record<string, string> = {
  name: "Nom",
  slug: "Lien",
  price: "Prix",
  description: "Description",
  available: "Disponible",
  active: "Actif",
  category: "Catégorie",
  categoryId: "Catégorie",
  labels: "Étiquettes",
  image: "Image",
  status: "Statut",
  reason: "Motif",
  phone: "Téléphone",
  address: "Adresse",
  email: "E-mail",
  text: "Texte",
  date: "Date",
  count: "Éléments",
  role: "Rôle",
  etaMinutes: "Délai (min)",
  override: "Forcé par l'équipe",
  lat: "Latitude",
  lng: "Longitude",
  from: "Du",
  to: "Au",
};

export const auditField = (key: string): string => FIELD[key] ?? key.replace(/([A-Z])/g, " $1").replace(/[._]/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());

export function auditValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "vide";
  if (typeof value === "boolean") return value ? "Oui" : "Non";
  if (typeof value === "string") return value in ORDER_STATUS_SHORT ? ORDER_STATUS_SHORT[value as OrderStatus] : value;
  if (typeof value === "number") return String(value);
  return JSON.stringify(value);
}

export interface AuditRow {
  field: string;
  from?: string;
  to?: string;
  /** Plain value when there is no before/after. */
  value?: string;
}

const isChange = (v: unknown): v is { from: unknown; to: unknown } => typeof v === "object" && v !== null && !Array.isArray(v) && "from" in v && "to" in v;

/** Turns the stored diff into labelled rows: before/after when we have both, a plain value otherwise. */
export function auditRows(diff: Record<string, unknown> | null): AuditRow[] {
  if (!diff) return [];
  const rows: AuditRow[] = [];
  const entries = Object.entries(diff);
  // Order transitions store `{ from: status, to: status }` at the top level.
  if ("from" in diff && "to" in diff && !isChange(diff.from)) {
    rows.push({ field: "Statut", from: auditValue(diff.from), to: auditValue(diff.to) });
    for (const [k, v] of entries) if (k !== "from" && k !== "to") rows.push({ field: auditField(k), value: auditValue(v) });
    return rows;
  }
  for (const [k, v] of entries) {
    if (k === "changes" && typeof v === "object" && v !== null) {
      for (const [ck, cv] of Object.entries(v)) rows.push(isChange(cv) ? { field: auditField(ck), from: auditValue(cv.from), to: auditValue(cv.to) } : { field: auditField(ck), value: auditValue(cv) });
    } else if (isChange(v)) {
      rows.push({ field: auditField(k), from: auditValue(v.from), to: auditValue(v.to) });
    } else {
      rows.push({ field: auditField(k), value: auditValue(v) });
    }
  }
  return rows;
}
