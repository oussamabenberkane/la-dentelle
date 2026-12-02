import { connection, NextResponse, type NextRequest } from "next/server";
import { TrackingQuerySchema } from "@/lib/contracts/orders";
import { isGuestLinkExpiredFor } from "@/lib/server/orders/queries";
import { getTrackingForViewer } from "@/lib/server/tracking/tracking";

/**
 * GET /api/orders/[id]/tracking?t=<guest token>: polled by /suivi every ~5-10 s while visible.
 * Never cached. Unknown id, wrong token and someone else's order all answer the same 404.
 */
const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await ctx.params;
  const parsed = TrackingQuerySchema.safeParse({ id, t: request.nextUrl.searchParams.get("t") ?? undefined });
  if (!parsed.success) return NextResponse.json({ message: "Commande introuvable." }, { status: 404, headers: NO_STORE });
  try {
    const tracking = await getTrackingForViewer(parsed.data.id, parsed.data.t ?? null);
    if (!tracking) {
      // CR-8: only a holder of the valid token learns the link expired; everyone else gets the plain 404.
      if (await isGuestLinkExpiredFor(parsed.data.id, parsed.data.t ?? null)) {
        return NextResponse.json({ message: "Ce lien de suivi a expiré.", expired: true }, { status: 404, headers: NO_STORE });
      }
      return NextResponse.json({ message: "Commande introuvable." }, { status: 404, headers: NO_STORE });
    }
    return NextResponse.json(tracking, { headers: NO_STORE });
  } catch (error) {
    console.error("[tracking] failed:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ message: "Une erreur est survenue. Réessayez." }, { status: 500, headers: NO_STORE });
  }
}
