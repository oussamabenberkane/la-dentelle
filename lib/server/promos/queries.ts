import "server-only";
import { and, count, eq, inArray, isNull, or, gt } from "drizzle-orm";
import { promoCodes, promoRedemptions } from "@/db/schema";
import type { PromoDTO } from "@/lib/contracts/promos";
import { requireCustomer } from "../auth/dal";
import { getDb } from "../db";
import { describePromo, showcaseTextOf, showcaseWindowOpen } from "./describe";

/**
 * The signed-in customer's codes (uncached, personal data): their personal codes (the welcome code,
 * kept visible once used so the account page can say so) plus the public codes that are active and
 * still usable for them (owner decision 2026-11-25). Throws `AuthError` when signed out.
 */
export async function getMyPromos(): Promise<PromoDTO[]> {
  const viewer = await requireCustomer();
  const db = getDb();
  const now = new Date();
  const rows = await db
    .select()
    .from(promoCodes)
    .where(
      and(
        eq(promoCodes.active, true),
        or(isNull(promoCodes.ownerUserId), eq(promoCodes.ownerUserId, viewer.userId)),
        or(isNull(promoCodes.endsAt), gt(promoCodes.endsAt, now)),
      ),
    );
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);
  const [global, mine] = await Promise.all([
    db
      .select({ id: promoRedemptions.promoCodeId, n: count() })
      .from(promoRedemptions)
      .where(inArray(promoRedemptions.promoCodeId, ids))
      .groupBy(promoRedemptions.promoCodeId),
    db
      .select({ id: promoRedemptions.promoCodeId, n: count() })
      .from(promoRedemptions)
      .where(and(inArray(promoRedemptions.promoCodeId, ids), eq(promoRedemptions.userId, viewer.userId)))
      .groupBy(promoRedemptions.promoCodeId),
  ]);
  const globalN = new Map(global.map((g) => [g.id, g.n]));
  const mineN = new Map(mine.map((g) => [g.id, g.n]));
  const t = now.getTime();

  const out: PromoDTO[] = [];
  for (const r of rows) {
    const started = !r.startsAt || r.startsAt.getTime() <= t;
    const exhausted = r.maxRedemptions !== null && (globalN.get(r.id) ?? 0) >= r.maxRedemptions;
    const usedByMe = r.perCustomerLimit !== null && (mineN.get(r.id) ?? 0) >= r.perCustomerLimit;
    const usable = started && !exhausted && !usedByMe;
    const personal = r.ownerUserId !== null;
    // Public codes are only listed while usable (no clutter, no announcing future codes).
    if (!personal && !usable) continue;
    out.push({
      id: r.id,
      code: r.code,
      kind: r.kind,
      value: r.value,
      minSubtotal: r.minSubtotal,
      startsAt: r.startsAt?.getTime() ?? null,
      endsAt: r.endsAt?.getTime() ?? null,
      isWelcome: r.isWelcome,
      label: describePromo(r),
      usable,
      showcase: usable && showcaseWindowOpen(r, t) ? showcaseTextOf(r) : null,
    });
  }
  return out.sort((a, b) => Number(b.usable) - Number(a.usable) || Number(b.showcase !== null) - Number(a.showcase !== null) || Number(b.isWelcome) - Number(a.isWelcome) || a.code.localeCompare(b.code));
}
