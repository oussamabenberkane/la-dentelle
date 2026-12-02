import "server-only";
import { count, desc, eq, sql } from "drizzle-orm";
import { promoCodes, promoRedemptions, settings } from "@/db/schema";
import type { PromoAdminDTO, PromoUsageDTO, WelcomePromoConfigDTO } from "@/lib/contracts/promos";
import { z } from "zod";
import { requireStaff } from "../auth/dal";
import { getDb } from "../db";
import { promoStatusOf, showcaseStateOf } from "./describe";

/** Back-office promo reads (`promos:write`). Throw `AuthError` for the wrong role. */

export async function listPromos(): Promise<PromoAdminDTO[]> {
  await requireStaff("promos:write");
  const db = getDb();
  const [rows, counts] = await Promise.all([
    db.select().from(promoCodes).orderBy(desc(promoCodes.createdAt)).limit(500),
    db.select({ id: promoRedemptions.promoCodeId, n: count() }).from(promoRedemptions).groupBy(promoRedemptions.promoCodeId),
  ]);
  const byId = new Map(counts.map((c) => [c.id, c.n]));
  const now = Date.now();
  return rows.map((r) => {
    const redemptionCount = byId.get(r.id) ?? 0;
    const status = promoStatusOf({ active: r.active, startsAt: r.startsAt, endsAt: r.endsAt, maxRedemptions: r.maxRedemptions, redemptionCount }, now);
    return {
      id: r.id,
      code: r.code,
      kind: r.kind,
      value: r.value,
      minSubtotal: r.minSubtotal,
      startsAt: r.startsAt?.getTime() ?? null,
      endsAt: r.endsAt?.getTime() ?? null,
      maxRedemptions: r.maxRedemptions,
      perCustomerLimit: r.perCustomerLimit,
      active: r.active,
      isWelcome: r.isWelcome,
      ownerUserId: r.ownerUserId,
      status,
      redemptionCount,
      createdAt: r.createdAt.getTime(),
      showcaseActive: r.showcaseActive,
      showcaseStartsAt: r.showcaseStartsAt?.getTime() ?? null,
      showcaseEndsAt: r.showcaseEndsAt?.getTime() ?? null,
      showcaseTitle: r.showcaseTitle,
      showcaseMessage: r.showcaseMessage,
      showcaseState: showcaseStateOf(r, status, now),
    };
  });
}

export async function getPromoUsage(id: string): Promise<PromoUsageDTO | null> {
  await requireStaff("promos:write");
  if (!z.uuid().safeParse(id).success) return null;
  const db = getDb();
  const [promo] = await db.select({ id: promoCodes.id }).from(promoCodes).where(eq(promoCodes.id, id)).limit(1);
  if (!promo) return null;
  const [[agg], recent] = await Promise.all([
    db
      .select({ n: count(), total: sql<number>`coalesce(sum(${promoRedemptions.discount}), 0)::int` })
      .from(promoRedemptions)
      .where(eq(promoRedemptions.promoCodeId, id)),
    db
      .select({ orderId: promoRedemptions.orderId, discount: promoRedemptions.discount, redeemedAt: promoRedemptions.redeemedAt })
      .from(promoRedemptions)
      .where(eq(promoRedemptions.promoCodeId, id))
      .orderBy(desc(promoRedemptions.redeemedAt))
      .limit(20),
  ]);
  return {
    promoId: id,
    redemptionCount: agg?.n ?? 0,
    totalDiscount: Number(agg?.total ?? 0),
    recent: recent.map((r) => ({ orderId: r.orderId, discount: r.discount, redeemedAt: r.redeemedAt.getTime() })),
  };
}

export async function getWelcomePromoConfig(): Promise<WelcomePromoConfigDTO | null> {
  await requireStaff("promos:write");
  const [row] = await getDb().select().from(settings).where(eq(settings.id, 1)).limit(1);
  if (!row) return null;
  return {
    active: row.welcomePromoActive,
    kind: row.welcomePromoKind,
    value: row.welcomePromoValue,
    minSubtotal: row.welcomePromoMinSubtotal,
    validDays: row.welcomePromoValidDays,
  };
}
