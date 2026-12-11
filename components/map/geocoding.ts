/** Browser-side MapTiler geocoding (address search and reverse lookup), biased to Algiers. */

export interface Place {
  /** Full line shown in the search results. */
  label: string;
  /** Street with number when the result is that precise, else "". */
  street: string;
  /** Neighbourhood or town, else "". */
  area: string;
  lat: number;
  lng: number;
}

export const MAPTILER_KEY = process.env.NEXT_PUBLIC_MAPTILER_KEY ?? "";
export const ALGIERS_CENTER = { lat: 36.752, lng: 3.042 };

interface Feature {
  id: string;
  text: string;
  place_name: string;
  address?: string;
  place_type?: string[];
  center: [number, number];
  context?: { id: string; text: string }[];
}

/** Most local first. */
const AREA_TYPES = ["neighbourhood", "locality", "place", "municipal_district", "municipality"];

function toPlace(f: Feature): Place {
  const parts = [{ id: f.id, text: f.text }, ...(f.context ?? [])];
  const area = AREA_TYPES.map((t) => parts.find((p) => p.id.startsWith(`${t}.`))?.text).find(Boolean) ?? "";
  const isStreet = f.place_type?.some((t) => t === "address" || t === "road" || t === "street") ?? false;
  return {
    label: f.place_name,
    street: isStreet ? [f.address, f.text].filter(Boolean).join(" ").slice(0, 120) : "",
    area: area.slice(0, 80),
    lng: f.center[0],
    lat: f.center[1],
  };
}

async function request(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<Place[]> {
  const query = new URLSearchParams({ key: MAPTILER_KEY, language: "fr", ...params });
  const res = await fetch(`https://api.maptiler.com/geocoding/${path}.json?${query}`, { signal });
  if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
  const data = (await res.json()) as { features?: Feature[] };
  return (data.features ?? []).map(toPlace);
}

export const searchPlaces = (text: string, signal: AbortSignal) =>
  request(encodeURIComponent(text), { country: "dz", proximity: `${ALGIERS_CENTER.lng},${ALGIERS_CENTER.lat}`, limit: "5" }, signal);

/** What is at this point. Null when nothing is found or the service is unreachable: the pin stays valid. */
export async function reverseGeocode(lat: number, lng: number): Promise<Place | null> {
  if (!MAPTILER_KEY) return null;
  try {
    return (await request(`${lng},${lat}`, {}))[0] ?? null;
  } catch {
    return null;
  }
}
