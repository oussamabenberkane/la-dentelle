import "server-only";

/** Rough bounds around Béjaïa (+ margin): catches swapped lat/lng and typos. */
export const SERVICE_BOUNDS = { latMin: 36.55, latMax: 36.95, lngMin: 4.75, lngMax: 5.35 } as const;

export function isInServiceArea(lat: number, lng: number): boolean {
  return lat >= SERVICE_BOUNDS.latMin && lat <= SERVICE_BOUNDS.latMax && lng >= SERVICE_BOUNDS.lngMin && lng <= SERVICE_BOUNDS.lngMax;
}
