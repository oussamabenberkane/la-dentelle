import type { ChangePreference } from "@/lib/contracts/enums";
import { formatPrice } from "@/lib/format";

/** Owner decisions of 2026-11-28 (docs/design/admin-ops.md §1). */
export const ETA_PRESETS = [20, 30, 45, 60] as const;
export const ETA_DEFAULT = 30;
export const ETA_MIN = 5;
export const ETA_MAX = 180;

export const REFUSAL_REASONS = ["Plat épuisé", "Trop de commandes", "Zone hors service"] as const;
export const CANCEL_REASONS = ["Client injoignable", "Erreur de commande", "Plat indisponible", "Livraison impossible"] as const;
export const OTHER_REASON = "Autre";

/** Polling: ~5 s while visible, exponential backoff on errors. */
export const FEED_INTERVAL_MS = 5_000;
export const FEED_BACKOFF_MAX_MS = 60_000;
export const FEED_TIMEOUT_MS = 8_000;

/** Repeat period of the new-order chime until acknowledged. */
export const CHIME_REPEAT_MS = 6_000;

/** Courier GPS: post at most every 10 s. */
export const POSITION_INTERVAL_MS = 10_000;
export const WEAK_ACCURACY_M = 100;
export const STALE_FIX_MS = 30_000;

/** localStorage keys (per device). */
export const LS_SOUND = "ld-ops-sound";
export const LS_ACKED = "ld-ops-acked";
export const LS_WAKE = "ld-ops-wake";

/** Short, kitchen-readable form: "Monnaie : 2 000 DA" or "Appoint". */
export function changeShort(pref: ChangePreference): string {
  return pref === "exact" ? "Appoint" : `Monnaie : ${formatPrice(Number(pref))}`;
}

/** Long form for the detail page. */
export function changeLong(pref: ChangePreference): string {
  return pref === "exact" ? "Le client paiera le compte exact." : `Le client paiera avec un billet de ${formatPrice(Number(pref))} : prévoir la monnaie.`;
}

/** Order id from a free-text search, e.g. "ld-90101" or "90101" → "LD-90101" (null if not an id). */
export function asOrderId(input: string): string | null {
  const m = /^(?:ld-?)?(\d{4,8})$/i.exec(input.trim());
  return m ? `LD-${m[1]}` : null;
}

/** Link that opens the device's maps app on the delivery address. */
export function mapsLink(parts: { street: string; building?: string; zoneName: string }): string {
  const q = [parts.street, parts.zoneName.split(" / ")[0], "Alger, Algérie"].filter(Boolean).join(", ");
  return `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(q)}`;
}

export const telHref = (phone: string): string => {
  const d = phone.replace(/\D/g, "").replace(/^213/, "").replace(/^0/, "");
  return `tel:+213${d}`;
};
