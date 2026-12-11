/** Map points of the demo addresses (Béjaïa). */
export const PLACES = {
  edimco: { area: "Edimco", lat: 36.7478, lng: 5.0532 },
  ihaddaden: { area: "Ihaddaden", lat: 36.7442, lng: 5.0405 },
  "centre-ville": { area: "Centre-ville", lat: 36.7525, lng: 5.0745 },
  "sidi-ahmed": { area: "Sidi Ahmed", lat: 36.7395, lng: 5.0425 },
} as const;

export type PlaceId = keyof typeof PLACES;

export const DELIVERY_FEE = 300;

/** The restaurant (plus code P2WX+5VP, Bd Krim Belkacem). */
export const RESTAURANT_POINT = { lat: 36.7455, lng: 5.0497 } as const;
