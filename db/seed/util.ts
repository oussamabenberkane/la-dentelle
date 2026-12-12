import { createHash, createHmac } from "node:crypto";

/** Deterministic RFC 4122 (v5-style) UUID from a name: same name, same id, on every run. */
export function seedUuid(name: string): string {
  const h = createHash("sha1").update(`la-dentelle-seed:${name}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const hex = h.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Guest tracking token hash used by the seed: hex HMAC-SHA256(GUEST_TOKEN_SECRET, token).
 * Same convention as `hashGuestToken` in `lib/server/orders/tokens.ts` for `orders.guest_token_hash`.
 */
export function hashGuestToken(token: string, secret: string): string {
  return createHmac("sha256", secret).update(token).digest("hex");
}

export const MIN = 60_000;
export const DAY = 86_400_000;

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Point at fraction `t` (0..1) along a polyline, by cumulative distance. */
export function pointAlong(route: { lat: number; lng: number }[], t: number) {
  const segs = route.slice(1).map((p, i) => haversineKm(route[i], p));
  const total = segs.reduce((a, b) => a + b, 0);
  let target = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i] || i === segs.length - 1) {
      const f = segs[i] === 0 ? 0 : Math.min(1, target / segs[i]);
      return {
        lat: route[i].lat + (route[i + 1].lat - route[i].lat) * f,
        lng: route[i].lng + (route[i + 1].lng - route[i].lng) * f,
      };
    }
    target -= segs[i];
  }
  return route[route.length - 1];
}
