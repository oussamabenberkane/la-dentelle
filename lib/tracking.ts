/**
 * Tracking helpers. Live data comes from `GET /api/orders/[id]/tracking` (`TrackingDTO`); nothing is
 * simulated any more. Only the static-map fallback needs a projection.
 */
export interface LatLng {
  lat: number;
  lng: number;
}

/** Approximate bounds of /images/map-bejaia.png (static tile of Béjaïa), used when the live map is unavailable. */
export const MAP_BOUNDS = { north: 36.78145, south: 36.71267, west: 4.99586, east: 5.11602 };

export function projectToMap(p: LatLng) {
  return {
    x: (p.lng - MAP_BOUNDS.west) / (MAP_BOUNDS.east - MAP_BOUNDS.west),
    y: (MAP_BOUNDS.north - p.lat) / (MAP_BOUNDS.north - MAP_BOUNDS.south),
  };
}

export function haversineKm(a: LatLng, b: LatLng) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
