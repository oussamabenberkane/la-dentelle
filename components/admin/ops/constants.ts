/** Owner decisions of 2026-11-28 (docs/design/admin-ops.md §1). */
export const ETA_PRESETS = [20, 30, 45, 60] as const;
export const ETA_DEFAULT = 30;
export const ETA_MIN = 5;
export const ETA_MAX = 180;

export const REFUSAL_REASONS = ["Plat épuisé", "Trop de commandes", "Adresse trop éloignée"] as const;
export const CANCEL_REASONS = ["Client injoignable", "Erreur de commande", "Plat indisponible", "Livraison impossible"] as const;
export const OTHER_REASON = "Autre";

/** Polling: ~5 s while visible, exponential backoff on errors. */
export const FEED_INTERVAL_MS = 5_000;
export const FEED_BACKOFF_MAX_MS = 60_000;
export const FEED_TIMEOUT_MS = 8_000;

/** Courier GPS: post at most every 10 s. */
export const POSITION_INTERVAL_MS = 10_000;
export const WEAK_ACCURACY_M = 100;
export const STALE_FIX_MS = 30_000;

/** localStorage keys (per device). */
export const LS_SOUND = "ld-ops-sound";
export const LS_ACKED = "ld-ops-acked";
export const LS_WAKE = "ld-ops-wake";

/** Order id from a free-text search, e.g. "ld-90101" or "90101" → "LD-90101" (null if not an id). */
export function asOrderId(input: string): string | null {
  const m = /^(?:ld-?)?(\d{4,8})$/i.exec(input.trim());
  return m ? `LD-${m[1]}` : null;
}

/** Link that opens the device's maps app with directions to the customer's pin. */
export function mapsLink({ lat, lng }: { lat: number; lng: number }): string {
  return `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${lat},${lng}`;
}

export const telHref = (phone: string): string => {
  const d = phone.replace(/\D/g, "").replace(/^213/, "").replace(/^0/, "");
  return `tel:+213${d}`;
};

const nationalDigits = (phone: string): string => phone.replace(/\D/g, "").replace(/^213/, "").replace(/^0/, "");

/** WhatsApp chat with a pre-filled message. */
export const whatsappHref = (phone: string, text: string): string => `https://wa.me/213${nationalDigits(phone)}?text=${encodeURIComponent(text)}`;

/** SMS app with a pre-filled message (`?&body=` is understood by both Android and iOS). */
export const smsHref = (phone: string, text: string): string => `sms:+213${nationalDigits(phone)}?&body=${encodeURIComponent(text)}`;

/** One-tap messages from the courier to the customer. */
export const QUICK_MESSAGES = [
  "Je suis en route avec votre commande.",
  "J'arrive dans 5 minutes.",
  "Je suis devant chez vous.",
  "Je ne trouve pas l'adresse. Pouvez-vous m'appeler ?",
] as const;

/** Straight-line distance in metres (haversine). */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  return `${(m / 1000).toFixed(1).replace(".", ",")} km`;
}
