import { connection, NextResponse } from "next/server";
import { buildAccountExport } from "@/lib/server/account/export";
import { requireCustomer } from "@/lib/server/auth/dal";
import { isAuthError } from "@/lib/server/auth/errors";
import { limit, rateLimitMessage } from "@/lib/server/security/ratelimit";

/**
 * GET /api/account/export — the signed-in customer's data as a JSON download.
 * 401 when signed out, 429 when asked too often (3 per hour), never cached.
 */
const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET() {
  // Personal data: always request-time, never prerendered at build.
  await connection();
  try {
    const viewer = await requireCustomer();
    const rl = await limit("export", viewer.userId);
    if (!rl.ok) {
      return NextResponse.json(
        { message: rateLimitMessage(rl.retryAfterSec) },
        { status: 429, headers: { ...NO_STORE, "Retry-After": String(rl.retryAfterSec) } },
      );
    }
    const data = await buildAccountExport(viewer.userId);
    if (!data) return NextResponse.json({ message: "Compte introuvable." }, { status: 404, headers: NO_STORE });
    return new NextResponse(JSON.stringify(data, null, 2), {
      status: 200,
      headers: {
        ...NO_STORE,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="la-dentelle-mes-donnees.json"',
      },
    });
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ message: error.message }, { status: error.code === "UNAUTHENTICATED" ? 401 : 403, headers: NO_STORE });
    }
    console.error("[account/export] failed:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ message: "Une erreur est survenue. Réessayez." }, { status: 500, headers: NO_STORE });
  }
}
