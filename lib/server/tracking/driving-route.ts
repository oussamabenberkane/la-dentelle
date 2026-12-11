import "server-only";
import { cacheLife } from "next/cache";
import { z } from "zod";
import type { LngLat } from "@/lib/contracts/orders";
import type { LatLng } from "@/lib/tracking";
import { env } from "../env";

// `api.openrouteservice.org` was switched off on 2026-11-24 (410 Gone).
const ENDPOINT = "https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson";
const TIMEOUT_MS = 3000;
/** How far (metres) ORS may look for a road around each point; pins dropped in a courtyard are common. */
const SNAP_RADIUS_M = 1000;

const responseSchema = z.object({
  features: z
    .array(z.object({ geometry: z.object({ coordinates: z.array(z.tuple([z.number(), z.number()], z.number())).min(2) }) }))
    .min(1),
});

/** ~1 m precision: enough to draw, and it keeps the polled payload and the cache key small. */
const round = (v: number) => Math.round(v * 1e5) / 1e5;

/**
 * Cached on the two points, which never change for an order, so polling does not reach ORS.
 * A failure is cached too, but only for about a minute: an outage or a spent quota must not turn
 * every poll into a new call.
 */
async function fetchRoute(fromLng: number, fromLat: number, toLng: number, toLat: number): Promise<LngLat[] | null> {
  "use cache: remote";
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: env.ORS_API_KEY ?? "", "Content-Type": "application/json" },
      body: JSON.stringify({
        coordinates: [
          [fromLng, fromLat],
          [toLng, toLat],
        ],
        radiuses: [SNAP_RADIUS_M, SNAP_RADIUS_M],
        instructions: false,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = responseSchema.parse(await res.json());
    cacheLife({ stale: 3600, revalidate: 604_800, expire: 2_592_000 });
    return body.features[0].geometry.coordinates.map(([lng, lat]): LngLat => [round(lng), round(lat)]);
  } catch (error) {
    // The error name or status only: never the coordinates.
    console.warn(`[tracking] driving route unavailable: ${error instanceof Error ? (error.name === "Error" ? error.message : error.name) : "unknown"}`);
    cacheLife({ stale: 30, revalidate: 60, expire: 300 });
    return null;
  }
}

/** Road route between two points as `[lng, lat]` pairs, or `null` (no key, timeout, error). */
export async function getDrivingRoute(from: LatLng, to: LatLng): Promise<LngLat[] | null> {
  // Checked outside the cache, so adding the key takes effect immediately.
  if (!env.ORS_API_KEY) return null;
  return fetchRoute(round(from.lng), round(from.lat), round(to.lng), round(to.lat));
}
