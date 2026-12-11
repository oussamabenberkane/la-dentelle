import "server-only";

/** Rough bounds of the wilaya of Algiers (+ margin): catches swapped lat/lng and typos. */
export const ALGIERS_BOUNDS = { latMin: 36.45, latMax: 37.05, lngMin: 2.55, lngMax: 3.55 } as const;

export function isInsideAlgiers(lat: number, lng: number): boolean {
  return lat >= ALGIERS_BOUNDS.latMin && lat <= ALGIERS_BOUNDS.latMax && lng >= ALGIERS_BOUNDS.lngMin && lng <= ALGIERS_BOUNDS.lngMax;
}
