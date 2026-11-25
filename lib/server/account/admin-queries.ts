import "server-only";
import { and, count, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { account, customerAddresses, deliveryZones, orders, user } from "@/db/schema";
import type { AuthProvider } from "@/lib/contracts/account";
import type { OrderStatus } from "@/lib/contracts/enums";
import { requireStaff } from "../auth/dal";
import { getDb } from "../db";

/**
 * Back-office customer reads (`customers:read`). Shows contact data (email, phone) and order
 * activity; never password hashes, tokens, handover codes or session data. Throws `AuthError`.
 */

export const CustomerListQuerySchema = z.object({
  /** Matches name, email or phone (digits). */
  q: z.string().trim().max(80).optional(),
  page: z.number().int().min(1).max(10_000).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
});
export type CustomerListQuery = z.input<typeof CustomerListQuerySchema>;

export interface CustomerListItemDTO {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  memberSince: number;
  /** Orders placed from this account (any status). */
  orderCount: number;
  /** Sum of `total` for delivered orders, in DA. */
  deliveredTotal: number;
  lastOrderAt: number | null;
}

export interface CustomerListDTO {
  customers: CustomerListItemDTO[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CustomerDetailDTO extends CustomerListItemDTO {
  providers: AuthProvider[];
  consentAt: number | null;
  addresses: { label: string; zoneName: string; street: string; building: string; isDefault: boolean }[];
  recentOrders: { id: string; status: OrderStatus; total: number; createdAt: number }[];
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

function split(name: string, first: string | null, last: string | null) {
  const [f = "", ...rest] = name.trim().split(/\s+/);
  return { firstName: first?.trim() || f, lastName: last?.trim() || rest.join(" ") };
}

async function aggregates(ids: string[]) {
  const map = new Map<string, { orderCount: number; deliveredTotal: number; lastOrderAt: number | null }>();
  if (ids.length === 0) return map;
  const rows = await getDb()
    .select({
      userId: orders.userId,
      orderCount: count(),
      deliveredTotal: sql<number>`coalesce(sum(${orders.total}) filter (where ${orders.status} = 'livree'), 0)::int`,
      lastOrderAt: sql<Date | null>`max(${orders.createdAt})`,
    })
    .from(orders)
    .where(inArray(orders.userId, ids))
    .groupBy(orders.userId);
  for (const r of rows) {
    if (!r.userId) continue;
    map.set(r.userId, {
      orderCount: r.orderCount,
      deliveredTotal: Number(r.deliveredTotal),
      lastOrderAt: r.lastOrderAt ? new Date(r.lastOrderAt).getTime() : null,
    });
  }
  return map;
}

export async function listCustomers(query: CustomerListQuery = {}): Promise<CustomerListDTO> {
  await requireStaff("customers:read");
  const q = CustomerListQuerySchema.parse(query);
  const conds: SQL[] = [isNull(user.deletedAt)];
  if (q.q) {
    const like = `%${escapeLike(q.q)}%`;
    const digits = q.q.replace(/\D/g, "");
    const clauses = [ilike(user.name, like), ilike(user.email, like)];
    if (digits.length >= 3) clauses.push(ilike(user.phone, `%${digits.replace(/^0/, "")}%`));
    conds.push(or(...clauses) as SQL);
  }
  const where = and(...conds);
  const db = getDb();

  const [rows, [totalRow]] = await Promise.all([
    db
      .select()
      .from(user)
      .where(where)
      .orderBy(desc(user.createdAt))
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize),
    db.select({ n: count() }).from(user).where(where),
  ]);
  const agg = await aggregates(rows.map((r) => r.id));

  return {
    customers: rows.map((r) => ({
      id: r.id,
      ...split(r.name, r.firstName, r.lastName),
      email: r.email,
      phone: r.phone,
      memberSince: r.createdAt.getTime(),
      orderCount: agg.get(r.id)?.orderCount ?? 0,
      deliveredTotal: agg.get(r.id)?.deliveredTotal ?? 0,
      lastOrderAt: agg.get(r.id)?.lastOrderAt ?? null,
    })),
    total: totalRow?.n ?? 0,
    page: q.page,
    pageSize: q.pageSize,
  };
}

export async function getCustomerDetail(id: string): Promise<CustomerDetailDTO | null> {
  await requireStaff("customers:read");
  if (!z.string().min(1).max(64).safeParse(id).success) return null;
  const db = getDb();
  const [row] = await db.select().from(user).where(and(eq(user.id, id), isNull(user.deletedAt))).limit(1);
  if (!row) return null;

  const [agg, addressRows, accountRows, recent] = await Promise.all([
    aggregates([row.id]),
    db
      .select({
        label: customerAddresses.label,
        zoneName: deliveryZones.name,
        street: customerAddresses.street,
        building: customerAddresses.building,
        isDefault: customerAddresses.isDefault,
      })
      .from(customerAddresses)
      .innerJoin(deliveryZones, eq(customerAddresses.communeId, deliveryZones.id))
      .where(eq(customerAddresses.userId, row.id))
      .orderBy(desc(customerAddresses.isDefault)),
    db.select({ providerId: account.providerId }).from(account).where(eq(account.userId, row.id)),
    db
      .select({ id: orders.id, status: orders.status, total: orders.total, createdAt: orders.createdAt })
      .from(orders)
      .where(eq(orders.userId, row.id))
      .orderBy(desc(orders.createdAt))
      .limit(20),
  ]);

  const known: readonly string[] = ["credential", "google", "facebook"];
  return {
    id: row.id,
    ...split(row.name, row.firstName, row.lastName),
    email: row.email,
    phone: row.phone,
    memberSince: row.createdAt.getTime(),
    orderCount: agg.get(row.id)?.orderCount ?? 0,
    deliveredTotal: agg.get(row.id)?.deliveredTotal ?? 0,
    lastOrderAt: agg.get(row.id)?.lastOrderAt ?? null,
    providers: [...new Set(accountRows.map((a) => a.providerId))].filter((p): p is AuthProvider => known.includes(p)),
    consentAt: row.consentAt?.getTime() ?? null,
    addresses: addressRows,
    recentOrders: recent.map((o) => ({ id: o.id, status: o.status, total: o.total, createdAt: o.createdAt.getTime() })),
  };
}
