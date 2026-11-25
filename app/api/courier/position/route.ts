import { and, eq } from "drizzle-orm";
import { connection, NextResponse } from "next/server";
import { courierPositions, orders } from "@/db/schema";
import { CourierPositionInputSchema } from "@/lib/contracts/orders";
import { requireStaff } from "@/lib/server/auth/dal";
import { isAuthError } from "@/lib/server/auth/errors";
import { getDb } from "@/lib/server/db";
import { limit, rateLimitMessage } from "@/lib/server/security/ratelimit";

/**
 * POST /api/courier/position  { orderId, lat, lng, accuracy, recordedAt } -> 204.
 * Only the courier ASSIGNED to the order, while it is `en_route`. Coordinates must fall in the Algiers
 * area, accuracy must be plausible and the device clock close to the server's. ~1 post per 5-10 s.
 */
const NO_STORE = { "Cache-Control": "no-store" } as const;
const MAX_BODY_BYTES = 2048;

/** Generous box around the wilaya of Algiers (the delivery zones all sit inside it). */
const ALGIERS_BOUNDS = { latMin: 36.4, latMax: 37.1, lngMin: 2.4, lngMax: 3.7 } as const;
const MAX_ACCURACY_M = 1000;
const MAX_PAST_MS = 5 * 60_000;
const MAX_FUTURE_MS = 2 * 60_000;

const json = (status: number, message: string) => NextResponse.json({ message }, { status, headers: NO_STORE });

export async function POST(request: Request) {
  await connection();
  try {
    const staff = await requireStaff("deliveries:own");

    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return json(413, "Requête trop volumineuse.");
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return json(400, "Corps de requête invalide.");
    }
    const parsed = CourierPositionInputSchema.safeParse(body);
    if (!parsed.success) return json(422, "Position invalide.");
    const p = parsed.data;

    const inBox =
      p.lat >= ALGIERS_BOUNDS.latMin && p.lat <= ALGIERS_BOUNDS.latMax && p.lng >= ALGIERS_BOUNDS.lngMin && p.lng <= ALGIERS_BOUNDS.lngMax;
    if (!inBox) return json(422, "Position hors de la zone de livraison.");
    if (p.accuracy !== null && p.accuracy > MAX_ACCURACY_M) return json(422, "Précision GPS insuffisante.");
    const now = Date.now();
    if (p.recordedAt < now - MAX_PAST_MS || p.recordedAt > now + MAX_FUTURE_MS) {
      return json(422, "L'heure de l'appareil est incorrecte.");
    }

    const rl = await limit("courierPosition", staff.staff.id);
    if (!rl.ok) {
      return NextResponse.json(
        { message: rateLimitMessage(rl.retryAfterSec) },
        { status: 429, headers: { ...NO_STORE, "Retry-After": String(rl.retryAfterSec) } },
      );
    }

    const db = getDb();
    const [order] = await db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.id, p.orderId), eq(orders.courierStaffId, staff.staff.id), eq(orders.status, "en_route")))
      .limit(1);
    if (!order) return json(409, "Cette commande n'est pas en livraison à votre nom.");

    await db.insert(courierPositions).values({
      orderId: p.orderId,
      courierStaffId: staff.staff.id,
      lat: p.lat,
      lng: p.lng,
      accuracy: p.accuracy,
      recordedAt: new Date(p.recordedAt),
    });
    return new NextResponse(null, { status: 204, headers: NO_STORE });
  } catch (error) {
    if (isAuthError(error)) return json(error.code === "UNAUTHENTICATED" ? 401 : 403, error.message);
    console.error("[courier/position] failed:", error instanceof Error ? error.message : "unknown");
    return json(500, "Une erreur est survenue. Réessayez.");
  }
}
