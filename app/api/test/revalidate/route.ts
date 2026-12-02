import { revalidateTag } from "next/cache";
import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { CACHE_TAGS } from "@/lib/contracts/cache-tags";
import { env } from "@/lib/server/env";
import { safeEqual } from "@/lib/server/orders/tokens";

/**
 * POST /api/test/revalidate: TEST-ONLY switch used by the e2e suite to expire cached reads after it
 * changed opening hours, the pause flag or the catalogue directly in the database (they are cached for
 * up to one hour, so a raw SQL change would otherwise never show).
 *
 * It answers 404 unless `E2E_TEST_HOOKS=true`, and `env.ts` forces that flag to false in production, so
 * it cannot exist on a deployed site. It also needs `Authorization: Bearer $CRON_SECRET`, accepts only
 * the static tags of `lib/contracts/cache-tags.ts` plus `product:<slug>`, and touches no data.
 */
const NO_STORE = { "Cache-Control": "no-store" } as const;
const tagSchema = z.union([z.enum(Object.values(CACHE_TAGS) as [string, ...string[]]), z.string().regex(/^product:[a-z0-9-]{1,80}$/)]);
const bodySchema = z.object({ tags: z.array(tagSchema).min(1).max(8) });

export async function POST(request: Request) {
  await connection();
  if (!env.E2E_TEST_HOOKS) return new NextResponse(null, { status: 404, headers: NO_STORE });

  const secret = env.CRON_SECRET;
  if (!secret) return NextResponse.json({ message: "CRON_SECRET n'est pas configuré." }, { status: 503, headers: NO_STORE });
  if (!safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return NextResponse.json({ message: "Non autorisé." }, { status: 401, headers: NO_STORE });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Corps invalide." }, { status: 400, headers: NO_STORE });

  for (const tag of parsed.data.tags) revalidateTag(tag, { expire: 0 });
  return NextResponse.json({ ok: true, tags: parsed.data.tags }, { headers: NO_STORE });
}
