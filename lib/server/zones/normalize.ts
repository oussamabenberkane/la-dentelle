import "server-only";
/**
 * Zone alias normalisation (pure). Identical to the `norm` of `components/home/DeliveryEstimator.tsx`
 * (lowercase, strip accents, anything that is not a-z becomes a space), plus a space collapse and trim
 * so stored aliases compare reliably: "Val d'Hydra" -> "val d hydra", "Chéraga" -> "cheraga".
 * The estimator matches a normalised query against these stored words.
 */
export function normalizeAlias(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Normalised, de-duplicated aliases of at least 2 characters (shorter ones would match everything). */
export function normalizeAliases(aliases: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of aliases) {
    const alias = normalizeAlias(raw);
    if (alias.length >= 2 && !out.includes(alias)) out.push(alias);
  }
  return out;
}

/** Rough bounds of the wilaya of Algiers (+ margin): catches swapped lat/lng and typos. */
export const ALGIERS_BOUNDS = { latMin: 36.45, latMax: 37.05, lngMin: 2.55, lngMax: 3.55 } as const;

export function isInsideAlgiers(lat: number, lng: number): boolean {
  return lat >= ALGIERS_BOUNDS.latMin && lat <= ALGIERS_BOUNDS.latMax && lng >= ALGIERS_BOUNDS.lngMin && lng <= ALGIERS_BOUNDS.lngMax;
}
