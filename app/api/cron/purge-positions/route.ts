import { sql } from "drizzle-orm";
import { connection, NextResponse } from "next/server";
import { getDb } from "@/lib/server/db";
import { env } from "@/lib/server/env";
import { safeEqual } from "@/lib/server/orders/tokens";

/**
 * GET /api/cron/purge-positions: deletes the GPS points of orders delivered, refused or cancelled more
 * than 24 h ago (privacy), plus any point older than 7 days as a safety net. Vercel Cron calls it with
 * `Authorization: Bearer $CRON_SECRET` (see vercel.json). On the Hobby plan a cron runs at most once a
 * day with up to ~1 h of timing slack, so a position lives 24-48 h after delivery.
 */
const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET(request: Request) {
  await connection();
  let secret: string | undefined;
  try {
    secret = env.CRON_SECRET;
  } catch {
    secret = undefined;
  }
  if (!secret) return NextResponse.json({ message: "CRON_SECRET n'est pas configuré." }, { status: 503, headers: NO_STORE });
  const header = request.headers.get("authorization") ?? "";
  if (!safeEqual(header, `Bearer ${secret}`)) return NextResponse.json({ message: "Non autorisé." }, { status: 401, headers: NO_STORE });

  try {
    const result = await getDb().execute(sql`
      delete from courier_positions
      where order_id in (
        select id from orders
        where status in ('livree', 'annulee', 'refusee')
          and coalesce(delivered_at, cancelled_at, refused_at, updated_at) < now() - interval '24 hours'
      )
      or recorded_at < now() - interval '7 days'
    `);
    return NextResponse.json({ deleted: result.rowCount ?? 0 }, { headers: NO_STORE });
  } catch (error) {
    console.error("[cron/purge-positions] failed:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ message: "La purge a échoué." }, { status: 500, headers: NO_STORE });
  }
}
