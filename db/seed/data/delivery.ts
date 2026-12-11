/** Map points of the demo addresses. */
export const PLACES = {
  hydra: { area: "Hydra", lat: 36.757, lng: 3.071 },
  "el-biar": { area: "El Biar", lat: 36.767, lng: 3.033 },
  "alger-centre": { area: "Alger Centre", lat: 36.773, lng: 3.06 },
  "ben-aknoun": { area: "Ben Aknoun", lat: 36.756, lng: 3.012 },
} as const;

export type PlaceId = keyof typeof PLACES;

export const DELIVERY_FEE = 600;

/** Restaurant departure point (`ATELIER` in lib/tracking.ts). */
export const RESTAURANT_POINT = { lat: 36.731, lng: 3.016 } as const;
