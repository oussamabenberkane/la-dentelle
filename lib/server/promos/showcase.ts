import "server-only";
import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { and, count, desc, eq, inArray, isNull, or, gt, sql } from "drizzle-orm";
import { promoCodes, promoRedemptions } from "@/db/schema";
import { CACHE_TAGS } from "@/lib/contracts/cache-tags";
import type { ShowcaseDTO } from "@/lib/contracts/promos";
import { getViewer } from "../auth/dal";
import { getDb } from "../db";
import { describePromo, showcaseTextOf, showcaseWindowOpen } from "./describe";

/**
 * Storefront showcase of promo codes (home banner). DISPLAY ONLY: the checkout and `placeOrder`
 * revalidate the code with `validatePromo`, and prices and discounts stay server-computed.
 *
 * A code is visible when the showcase switch is on, now is inside the showcase window, the code itself
 * is usable (active, inside its own dates, not exhausted) and, for a signed-in customer, they have not
 * used it up. Public codes are read from a tagged cache (home stays in the static shell); personal
 * codes are read per request for their owner only.
 */

type Row = typeof promoCodes.$inferSelect;

const ROW_LIMIT = 6;

/** Most recently showcased first (start of the window, else last edit). */
const sortKeyOf = (r: Row) => (r.showcaseStartsAt ?? r.updatedAt).getTime();

function toDto(r: Row): ShowcaseDTO {
  const text = showcaseTextOf(r);
  return {
    id: r.id,
    code: r.code,
    title: text.title,
    message: text.message,
    label: describePromo(r),
    minSubtotal: r.minSubtotal,
    endsAt: r.endsAt?.getTime() ?? null,
    personal: r.ownerUserId !== null,
    sortKey: sortKeyOf(r),
    perCustomerLimit: r.perCustomerLimit,
  };
}

/** Candidate rows (switch on, window not over) filtered by the code's own validity. */
async function visibleRows(owner: { userId: string } | null, now: number): Promise<Row[]> {
  const db = getDb();
  const at = new Date(now);
  const rows = await db
    .select()
    .from(promoCodes)
    .where(
      and(
        eq(promoCodes.showcaseActive, true),
        eq(promoCodes.active, true),
        owner ? eq(promoCodes.ownerUserId, owner.userId) : isNull(promoCodes.ownerUserId),
        or(isNull(promoCodes.showcaseEndsAt), gt(promoCodes.showcaseEndsAt, at)),
        or(isNull(promoCodes.endsAt), gt(promoCodes.endsAt, at)),
      ),
    )
    .orderBy(desc(sql`coalesce(${promoCodes.showcaseStartsAt}, ${promoCodes.updatedAt})`))
    .limit(ROW_LIMIT);
  const open = rows.filter((r) => showcaseWindowOpen(r, now) && (!r.startsAt || r.startsAt.getTime() <= now));
  const capped = open.filter((r) => r.maxRedemptions !== null);
  if (capped.length === 0) return open;
  const used = await db
    .select({ id: promoRedemptions.promoCodeId, n: count() })
    .from(promoRedemptions)
    .where(inArray(promoRedemptions.promoCodeId, capped.map((r) => r.id)))
    .groupBy(promoRedemptions.promoCodeId);
  const usedBy = new Map(used.map((u) => [u.id, u.n]));
  return open.filter((r) => r.maxRedemptions === null || (usedBy.get(r.id) ?? 0) < r.maxRedemptions);
}

/**
 * Public showcased codes visible right now, newest first. Cached and tagged (`promos:showcase`); an
 * admin edit refreshes it at once. Window boundaries and exhausted codes are caught by the short
 * revalidation (2 min); the checkout never trusts this list.
 */
export async function getPublicShowcase(): Promise<ShowcaseDTO[]> {
  "use cache";
  cacheTag(CACHE_TAGS.promosShowcase);
  cacheLife({ stale: 60, revalidate: 120, expire: 3600 });
  const rows = await visibleRows(null, Date.now());
  return rows.map(toDto);
}

/** Codes that `userId` already used up (per-customer limit reached). */
async function usedUpBy(userId: string, dtos: ShowcaseDTO[]): Promise<Set<string>> {
  const limited = dtos.filter((d) => d.perCustomerLimit !== null);
  if (limited.length === 0) return new Set();
  const rows = await getDb()
    .select({ id: promoRedemptions.promoCodeId, n: count() })
    .from(promoRedemptions)
    .where(and(inArray(promoRedemptions.promoCodeId, limited.map((d) => d.id)), eq(promoRedemptions.userId, userId)))
    .groupBy(promoRedemptions.promoCodeId);
  const n = new Map(rows.map((r) => [r.id, r.n]));
  return new Set(limited.filter((d) => (n.get(d.id) ?? 0) >= (d.perCustomerLimit ?? Infinity)).map((d) => d.id));
}

/**
 * The single banner for THIS visitor: the most recently showcased among the public codes and, when
 * signed in, their personal ones (minus the codes they have used up). Request-time (reads the session):
 * render under <Suspense>. Deduplicated per request.
 */
export const getShowcaseForViewer = cache(async (): Promise<ShowcaseDTO | null> => {
  const pub = await getPublicShowcase();
  let userId: string | null = null;
  try {
    userId = (await getViewer())?.userId ?? null;
  } catch {
    userId = null; // prerender of the static shell / session unavailable: behave as a guest
  }
  if (!userId) return pub[0] ?? null;
  const personal = (await visibleRows({ userId }, Date.now())).map(toDto);
  const all = [...pub, ...personal];
  const used = await usedUpBy(userId, all);
  return all.filter((d) => !used.has(d.id)).sort((a, b) => b.sortKey - a.sortKey)[0] ?? null;
});
