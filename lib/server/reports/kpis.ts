import "server-only";
import { and, count, desc, eq, gte, isNull, lt, notExists, notInArray, sql } from "drizzle-orm";
import { orderLines, orders, staffMembers, user } from "@/db/schema";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/contracts/enums";
import { algiersDateKey, algiersDayStart } from "@/lib/contracts/opening-hours";
import { DashboardRangeSchema, type DashboardKpisDTO, type DashboardRange } from "@/lib/contracts/reports";
import { requireStaff } from "../auth/dal";
import { getDb } from "../db";

/**
 * Dashboard figures (`reports:read`). Every figure is a COHORT BY PLACEMENT DATE (Algiers days): the
 * orders placed in the range, and what became of them. `revenue` is the sum of `total` of those that
 * ended `livree` (cash collected), so an order placed yesterday at 23:50 and delivered today counts
 * yesterday. Top dishes count lines of orders that were not refused or cancelled.
 */

const DAY = 86_400_000;
const DAYS: Record<DashboardRange, number> = { today: 1, "7d": 7, "30d": 30 };

/** Algiers calendar day of a timestamptz column, as `YYYY-MM-DD`. */
const dayOf = (col: typeof orders.createdAt) => sql<string>`to_char((${col} at time zone 'UTC') + interval '1 hour', 'YYYY-MM-DD')`;

export async function getDashboardKpis(rangeInput: DashboardRange): Promise<DashboardKpisDTO> {
  await requireStaff("reports:read");
  const range = DashboardRangeSchema.parse(rangeInput);
  const db = getDb();

  const todayStart = algiersDayStart(Date.now());
  const fromStart = todayStart - (DAYS[range] - 1) * DAY;
  const endExclusive = todayStart + DAY;
  const from = algiersDateKey(fromStart);
  const to = algiersDateKey(todayStart);
  const inRange = and(gte(orders.createdAt, new Date(fromStart)), lt(orders.createdAt, new Date(endExclusive)));

  const [perDayStatus, [timing], topRows, zoneRows, [newCust]] = await Promise.all([
    db
      .select({ day: dayOf(orders.createdAt), status: orders.status, n: count(), revenue: sql<number>`coalesce(sum(${orders.total}), 0)::int` })
      .from(orders)
      .where(inRange)
      .groupBy(dayOf(orders.createdAt), orders.status),
    db
      .select({ minutes: sql<number | null>`avg(extract(epoch from (${orders.deliveredAt} - ${orders.createdAt})) / 60)` })
      .from(orders)
      .where(and(inRange, eq(orders.status, "livree"))),
    db
      .select({
        slug: orderLines.productSlug,
        name: sql<string>`max(${orderLines.name})`,
        units: sql<number>`sum(${orderLines.quantity})::int`,
        revenue: sql<number>`sum(${orderLines.quantity} * ${orderLines.unitPrice})::int`,
      })
      .from(orderLines)
      .innerJoin(orders, eq(orderLines.orderId, orders.id))
      .where(and(inRange, notInArray(orders.status, ["refusee", "annulee"])))
      .groupBy(orderLines.productSlug)
      .orderBy(desc(sql`sum(${orderLines.quantity})`))
      .limit(8),
    db
      .select({
        zoneId: orders.communeId,
        zoneName: sql<string>`max(${orders.communeName})`,
        n: count(),
        revenue: sql<number>`coalesce(sum(${orders.total}) filter (where ${orders.status} = 'livree'), 0)::int`,
      })
      .from(orders)
      .where(inRange)
      .groupBy(orders.communeId)
      .orderBy(desc(count())),
    db
      .select({ n: count() })
      .from(user)
      .where(
        and(
          gte(user.createdAt, new Date(fromStart)),
          lt(user.createdAt, new Date(endExclusive)),
          isNull(user.deletedAt),
          notExists(db.select({ one: sql`1` }).from(staffMembers).where(eq(staffMembers.email, sql`lower(${user.email})`))),
        ),
      ),
  ]);

  const byStatus = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0])) as Record<OrderStatus, number>;
  const series = new Map<string, { date: string; orders: number; revenue: number }>();
  for (let t = fromStart; t < endExclusive; t += DAY) {
    const date = algiersDateKey(t);
    series.set(date, { date, orders: 0, revenue: 0 });
  }
  let revenue = 0;
  for (const r of perDayStatus) {
    byStatus[r.status] += r.n;
    const point = series.get(r.day);
    if (point) {
      point.orders += r.n;
      if (r.status === "livree") point.revenue += Number(r.revenue);
    }
    if (r.status === "livree") revenue += Number(r.revenue);
  }
  const orderCount = Object.values(byStatus).reduce((a, b) => a + b, 0);
  const deliveredCount = byStatus.livree;

  return {
    range,
    from,
    to,
    revenue,
    deliveredCount,
    orderCount,
    refusedCount: byStatus.refusee,
    cancelledCount: byStatus.annulee,
    averageBasket: deliveredCount > 0 ? Math.round(revenue / deliveredCount) : 0,
    newCustomers: newCust?.n ?? 0,
    averageDeliveryMinutes: timing?.minutes === null || timing?.minutes === undefined ? null : Math.round(Number(timing.minutes)),
    byStatus,
    series: [...series.values()],
    topProducts: topRows.map((r) => ({ slug: r.slug, name: r.name, units: Number(r.units), revenue: Number(r.revenue) })),
    byZone: zoneRows.map((r) => ({ zoneId: r.zoneId, zoneName: r.zoneName, orders: r.n, revenue: Number(r.revenue) })),
  };
}
