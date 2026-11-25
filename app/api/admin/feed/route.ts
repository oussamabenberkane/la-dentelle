import { connection, NextResponse, type NextRequest } from "next/server";
import { BoardQuerySchema } from "@/lib/contracts/orders";
import { requireStaff, type StaffViewer } from "@/lib/server/auth/dal";
import { isAuthError } from "@/lib/server/auth/errors";
import { getOrderBoard } from "@/lib/server/orders/board";

/**
 * GET /api/admin/feed?since=<epoch ms of the previous serverTime>: the live order board, polled every
 * ~5 s. `orders:read` (owner, manager, kitchen) gets every active order; a courier (`deliveries:own`)
 * only the orders assigned to them. Never cached.
 */
const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET(request: NextRequest) {
  await connection();
  try {
    let staff: StaffViewer;
    try {
      staff = await requireStaff("orders:read");
    } catch (error) {
      // Not a board role: a courier still gets their own list.
      if (isAuthError(error) && error.code === "FORBIDDEN") staff = await requireStaff("deliveries:own");
      else throw error;
    }
    const sinceParam = request.nextUrl.searchParams.get("since");
    const parsed = BoardQuerySchema.safeParse({ since: sinceParam ?? undefined });
    if (!parsed.success) return NextResponse.json({ message: "Paramètre « since » invalide." }, { status: 400, headers: NO_STORE });
    const board = await getOrderBoard(staff, parsed.data.since);
    return NextResponse.json(board, { headers: NO_STORE });
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ message: error.message }, { status: error.code === "UNAUTHENTICATED" ? 401 : 403, headers: NO_STORE });
    }
    console.error("[admin/feed] failed:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ message: "Une erreur est survenue. Réessayez." }, { status: 500, headers: NO_STORE });
  }
}
