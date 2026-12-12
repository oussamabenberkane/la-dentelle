import "server-only";
import { and, asc, count, desc, eq, ilike, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { account, customerAddresses, customerContacts, customerNotes, orderLines, orders, staffMembers, user } from "@/db/schema";
import type { AuthProvider } from "@/lib/contracts/account";
import { CONTACT_COOLDOWN_DAYS, CUSTOMER_SORTS, customerSegment, daysBetween, LAPSED_DAYS, NEW_DAYS, type ContactChannel, type CustomerSegment } from "@/lib/contracts/customers";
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
  sort: z.enum(CUSTOMER_SORTS).default("recent"),
  /** Only customers to win back (see `LAPSED_DAYS`). */
  lapsedOnly: z.boolean().default(false),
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
  /** Whole days since sign-up, computed on the server. */
  memberDays: number;
  /** Orders placed from this account (any status). */
  orderCount: number;
  /** Sum of `total` for delivered orders, in DA. */
  deliveredTotal: number;
  /** Average delivered basket in DA, null before the first delivery. */
  avgBasket: number | null;
  lastOrderAt: number | null;
  /** Whole days since the last order, computed on the server. */
  daysSinceLastOrder: number | null;
  segment: CustomerSegment;
  /** Last time staff reached out (call, WhatsApp, email), null if never. */
  lastContactAt: number | null;
  /** Whole days since the last contact, computed on the server. */
  daysSinceContact: number | null;
  /** Lapsed customer contacted within `CONTACT_COOLDOWN_DAYS`: shown as followed up, not counted as to chase. */
  followedUp: boolean;
}

export interface CustomerListDTO {
  customers: CustomerListItemDTO[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CustomerSummaryDTO {
  total: number;
  /** Signed up in the last `NEW_DAYS` days. */
  newCount: number;
  /** Ordered in the last 30 days. */
  activeCount: number;
  /** Ordered before, but not for `LAPSED_DAYS` days. */
  lapsedCount: number;
  /** Average delivered basket across all customers, in DA. */
  avgBasket: number | null;
}

export interface CustomerDetailDTO extends CustomerListItemDTO {
  providers: AuthProvider[];
  consentAt: number | null;
  firstOrderAt: number | null;
  addresses: { label: string; area: string; street: string; building: string; isDefault: boolean }[];
  recentOrders: { id: string; status: OrderStatus; total: number; createdAt: number }[];
  /** Most ordered dishes (units, delivered orders only). */
  usualDishes: { name: string; quantity: number }[];
  contacts: { id: string; channel: ContactChannel; note: string | null; at: number; by: string | null }[];
  note: { body: string; updatedAt: number; updatedBy: string | null } | null;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);
const DAY = 86_400_000;

function split(name: string, first: string | null, last: string | null) {
  const [f = "", ...rest] = name.trim().split(/\s+/);
  return { firstName: first?.trim() || f, lastName: last?.trim() || rest.join(" ") };
}

/** One row per customer with order figures. Built once and joined, so sorting and filtering happen in SQL. */
function aggregateSubquery() {
  return getDb()
    .select({
      userId: orders.userId,
      orderCount: count().as("order_count"),
      deliveredCount: sql<number>`count(*) filter (where ${orders.status} = 'livree')`.mapWith(Number).as("delivered_count"),
      deliveredTotal: sql<number>`coalesce(sum(${orders.total}) filter (where ${orders.status} = 'livree'), 0)`.mapWith(Number).as("delivered_total"),
      lastOrderAt: sql<Date | string | null>`max(${orders.createdAt})`.as("last_order_at"),
      firstOrderAt: sql<Date | string | null>`min(${orders.createdAt})`.as("first_order_at"),
    })
    .from(orders)
    .where(isNotNull(orders.userId))
    .groupBy(orders.userId)
    .as("agg");
}

/** Latest staff contact per customer. */
function contactSubquery() {
  return getDb()
    .select({
      userId: customerContacts.userId,
      lastContactAt: sql<Date | string | null>`max(${customerContacts.createdAt})`.as("last_contact_at"),
    })
    .from(customerContacts)
    .groupBy(customerContacts.userId)
    .as("contact");
}

type Agg = ReturnType<typeof aggregateSubquery>;
type Contact = ReturnType<typeof contactSubquery>;

/** SQL: lapsed (ordered, but not for `LAPSED_DAYS`) and not contacted within the cooldown. */
function toChaseCondition(agg: Agg, contact: Contact, now: number): SQL {
  const lapsed = new Date(now - LAPSED_DAYS * DAY).toISOString();
  const cooled = new Date(now - CONTACT_COOLDOWN_DAYS * DAY).toISOString();
  return sql`(${agg.lastOrderAt} < ${lapsed}::timestamptz and (${contact.lastContactAt} is null or ${contact.lastContactAt} < ${cooled}::timestamptz))`;
}

const ts = (v: Date | string | null | undefined) => (v ? new Date(v).getTime() : null);

function toListItem(
  r: { user: typeof user.$inferSelect; orderCount: number | null; deliveredCount: number | null; deliveredTotal: number | null; lastOrderAt: Date | string | null; lastContactAt: Date | string | null },
  now: number,
): CustomerListItemDTO {
  const memberSince = r.user.createdAt.getTime();
  const orderCount = r.orderCount ?? 0;
  const lastOrderAt = ts(r.lastOrderAt);
  const deliveredCount = r.deliveredCount ?? 0;
  const deliveredTotal = r.deliveredTotal ?? 0;
  const segment = customerSegment({ orderCount, lastOrderAt, memberSince }, now);
  const lastContactAt = ts(r.lastContactAt);
  return {
    id: r.user.id,
    ...split(r.user.name, r.user.firstName, r.user.lastName),
    email: r.user.email,
    phone: r.user.phone,
    memberSince,
    memberDays: daysBetween(memberSince, now),
    orderCount,
    deliveredTotal,
    avgBasket: deliveredCount > 0 ? Math.round(deliveredTotal / deliveredCount) : null,
    lastOrderAt,
    daysSinceLastOrder: lastOrderAt === null ? null : daysBetween(lastOrderAt, now),
    segment,
    lastContactAt,
    daysSinceContact: lastContactAt === null ? null : daysBetween(lastContactAt, now),
    followedUp: segment === "lapsed" && lastContactAt !== null && daysBetween(lastContactAt, now) < CONTACT_COOLDOWN_DAYS,
  };
}

function searchConds(q: string | undefined): SQL[] {
  const conds: SQL[] = [isNull(user.deletedAt)];
  if (q) {
    const like = `%${escapeLike(q)}%`;
    const digits = q.replace(/\D/g, "");
    const clauses = [ilike(user.name, like), ilike(user.email, like)];
    if (digits.length >= 3) clauses.push(ilike(user.phone, `%${digits.replace(/^0/, "")}%`));
    conds.push(or(...clauses) as SQL);
  }
  return conds;
}

function orderBy(sort: z.infer<typeof CustomerListQuerySchema>["sort"], agg: Agg): SQL[] {
  switch (sort) {
    case "spent":
      return [sql`coalesce(${agg.deliveredTotal}, 0) desc`, sql`${user.createdAt} desc`];
    case "orders":
      return [sql`coalesce(${agg.orderCount}, 0) desc`, sql`${user.createdAt} desc`];
    case "joined":
      return [sql`${user.createdAt} desc`];
    default:
      return [sql`${agg.lastOrderAt} desc nulls last`, sql`${user.createdAt} desc`];
  }
}

const rowShape = (agg: Agg, contact: Contact) => ({
  user,
  orderCount: agg.orderCount,
  deliveredCount: agg.deliveredCount,
  deliveredTotal: agg.deliveredTotal,
  lastOrderAt: agg.lastOrderAt,
  lastContactAt: contact.lastContactAt,
});

export async function listCustomers(query: CustomerListQuery = {}): Promise<CustomerListDTO> {
  await requireStaff("customers:read");
  const q = CustomerListQuerySchema.parse(query);
  const now = Date.now();
  const db = getDb();
  const agg = aggregateSubquery();
  const contact = contactSubquery();
  const conds = searchConds(q.q);
  if (q.lapsedOnly) conds.push(toChaseCondition(agg, contact, now));
  const where = and(...conds);

  const [rows, [totalRow]] = await Promise.all([
    db
      .select(rowShape(agg, contact))
      .from(user)
      .leftJoin(agg, eq(agg.userId, user.id))
      .leftJoin(contact, eq(contact.userId, user.id))
      .where(where)
      .orderBy(...orderBy(q.sort, agg))
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize),
    db.select({ n: count() }).from(user).leftJoin(agg, eq(agg.userId, user.id)).leftJoin(contact, eq(contact.userId, user.id)).where(where),
  ]);

  return { customers: rows.map((r) => toListItem(r, now)), total: totalRow?.n ?? 0, page: q.page, pageSize: q.pageSize };
}

/** The biggest delivered spenders: the "best customers" strip. */
export async function listTopCustomers(limit = 3): Promise<CustomerListItemDTO[]> {
  await requireStaff("customers:read");
  const now = Date.now();
  const agg = aggregateSubquery();
  const contact = contactSubquery();
  const rows = await getDb()
    .select(rowShape(agg, contact))
    .from(user)
    .innerJoin(agg, eq(agg.userId, user.id))
    .leftJoin(contact, eq(contact.userId, user.id))
    .where(and(isNull(user.deletedAt), sql`${agg.deliveredTotal} > 0`))
    .orderBy(sql`${agg.deliveredTotal} desc`, asc(user.createdAt))
    .limit(Math.min(Math.max(limit, 1), 10));
  return rows.map((r) => toListItem(r, now));
}

export async function getCustomerSummary(): Promise<CustomerSummaryDTO> {
  await requireStaff("customers:read");
  const now = Date.now();
  const db = getDb();
  const since = (days: number) => new Date(now - days * DAY);
  const agg = aggregateSubquery();
  const contact = contactSubquery();

  const [[people], [active], [lapsed], [basket]] = await Promise.all([
    db
      .select({ total: count(), fresh: sql<number>`count(*) filter (where ${user.createdAt} >= ${since(NEW_DAYS).toISOString()}::timestamptz)`.mapWith(Number) })
      .from(user)
      .where(isNull(user.deletedAt)),
    db
      .select({ n: sql<number>`count(distinct ${orders.userId})`.mapWith(Number) })
      .from(orders)
      .where(and(isNotNull(orders.userId), sql`${orders.createdAt} >= ${since(30).toISOString()}::timestamptz`)),
    db
      .select({ n: count() })
      .from(user)
      .innerJoin(agg, eq(agg.userId, user.id))
      .leftJoin(contact, eq(contact.userId, user.id))
      .where(and(isNull(user.deletedAt), toChaseCondition(agg, contact, now))),
    db
      .select({ avg: sql<number | null>`round(avg(${orders.total}))`.mapWith((v) => (v === null ? null : Number(v))) })
      .from(orders)
      .where(and(isNotNull(orders.userId), eq(orders.status, "livree"))),
  ]);

  return { total: people?.total ?? 0, newCount: people?.fresh ?? 0, activeCount: active?.n ?? 0, lapsedCount: lapsed?.n ?? 0, avgBasket: basket?.avg ?? null };
}

export async function getCustomerDetail(id: string): Promise<CustomerDetailDTO | null> {
  await requireStaff("customers:read");
  if (!z.string().min(1).max(64).safeParse(id).success) return null;
  const now = Date.now();
  const db = getDb();
  const agg = aggregateSubquery();
  const contact = contactSubquery();
  const [row] = await db
    .select({ ...rowShape(agg, contact), firstOrderAt: agg.firstOrderAt })
    .from(user)
    .leftJoin(agg, eq(agg.userId, user.id))
    .leftJoin(contact, eq(contact.userId, user.id))
    .where(and(eq(user.id, id), isNull(user.deletedAt)))
    .limit(1);
  if (!row) return null;

  const [addressRows, accountRows, recent, dishes, [note], contactRows] = await Promise.all([
    db
      .select({
        label: customerAddresses.label,
        area: customerAddresses.area,
        street: customerAddresses.street,
        building: customerAddresses.building,
        isDefault: customerAddresses.isDefault,
      })
      .from(customerAddresses)
      .where(eq(customerAddresses.userId, id))
      .orderBy(desc(customerAddresses.isDefault)),
    db.select({ providerId: account.providerId }).from(account).where(eq(account.userId, id)),
    db
      .select({ id: orders.id, status: orders.status, total: orders.total, createdAt: orders.createdAt })
      .from(orders)
      .where(eq(orders.userId, id))
      .orderBy(desc(orders.createdAt))
      .limit(20),
    db
      .select({ name: orderLines.name, quantity: sql<number>`sum(${orderLines.quantity})`.mapWith(Number) })
      .from(orderLines)
      .innerJoin(orders, eq(orders.id, orderLines.orderId))
      .where(and(eq(orders.userId, id), eq(orders.status, "livree")))
      .groupBy(orderLines.name)
      .orderBy(sql`sum(${orderLines.quantity}) desc`, asc(orderLines.name))
      .limit(3),
    db
      .select({ body: customerNotes.body, updatedAt: customerNotes.updatedAt, by: staffMembers.displayName })
      .from(customerNotes)
      .leftJoin(staffMembers, eq(staffMembers.id, customerNotes.updatedBy))
      .where(eq(customerNotes.userId, id))
      .limit(1),
    db
      .select({ id: customerContacts.id, channel: customerContacts.channel, note: customerContacts.note, at: customerContacts.createdAt, by: staffMembers.displayName })
      .from(customerContacts)
      .leftJoin(staffMembers, eq(staffMembers.id, customerContacts.contactedBy))
      .where(eq(customerContacts.userId, id))
      .orderBy(desc(customerContacts.createdAt))
      .limit(10),
  ]);

  const known: readonly string[] = ["credential", "google"];
  return {
    ...toListItem(row, now),
    providers: [...new Set(accountRows.map((a) => a.providerId))].filter((p): p is AuthProvider => known.includes(p)),
    consentAt: row.user.consentAt?.getTime() ?? null,
    firstOrderAt: ts(row.firstOrderAt),
    addresses: addressRows,
    recentOrders: recent.map((o) => ({ id: o.id, status: o.status, total: o.total, createdAt: o.createdAt.getTime() })),
    usualDishes: dishes,
    note: note ? { body: note.body, updatedAt: note.updatedAt.getTime(), updatedBy: note.by } : null,
    contacts: contactRows.map((c) => ({ id: c.id, channel: c.channel as ContactChannel, note: c.note, at: c.at.getTime(), by: c.by })),
  };
}
