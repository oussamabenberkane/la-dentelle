import "server-only";
import { and, desc, eq, gte, isNull, lt, sql, type SQL } from "drizzle-orm";
import { orders, promoCodes, staffMembers, user } from "@/db/schema";
import { ORDER_STATUS_SHORT } from "@/lib/contracts/order-status";
import { formatDate, formatPhone, formatTime } from "@/lib/format";
import { getDb } from "../db";

/**
 * CSV exports for Excel (French locale): UTF-8 BOM, `;` separator, CRLF, dates written with
 * `lib/format.ts` (Algiers time). Never contains handover codes, tracking tokens or password data.
 * Text cells that start with `= + - @` are prefixed with an apostrophe so a spreadsheet cannot run
 * them as a formula (CSV injection through a customer-typed name or street).
 */

const BOM = "﻿";
const SEP = ";";
const EOL = "\r\n";
export const MAX_EXPORT_ROWS = 20_000;
const DAY = 86_400_000;

type Cell = string | number | null | undefined;

function cell(value: Cell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  let s = value.replace(/\r?\n/g, " ");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[;"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  return BOM + [header, ...rows].map((r) => r.map(cell).join(SEP)).join(EOL) + EOL;
}

/** Algiers date key -> epoch ms of 00:00 Algiers that day. */
function dayStartOf(key: string): number {
  return Date.parse(`${key}T00:00:00Z`) - 60 * 60_000;
}

export interface ExportRange {
  from?: string | undefined;
  to?: string | undefined;
}

export async function buildOrdersCsv(range: ExportRange): Promise<string> {
  const conds: SQL[] = [];
  if (range.from) conds.push(gte(orders.createdAt, new Date(dayStartOf(range.from))));
  if (range.to) conds.push(lt(orders.createdAt, new Date(dayStartOf(range.to) + DAY)));
  const items = sql<string | null>`(select string_agg(l.quantity::text || ' x ' || l.name, ' | ' order by l.position) from order_lines l where l.order_id = ${orders.id})`;

  const rows = await getDb()
    .select({ o: orders, courier: staffMembers.displayName, promo: promoCodes.code, items })
    .from(orders)
    .leftJoin(staffMembers, eq(orders.courierStaffId, staffMembers.id))
    .leftJoin(promoCodes, eq(orders.promoCodeId, promoCodes.id))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(orders.createdAt))
    .limit(MAX_EXPORT_ROWS);

  const change = { exact: "Appoint", "1000": "Monnaie sur 1000", "2000": "Monnaie sur 2000", "5000": "Monnaie sur 5000" } as const;
  return toCsv(
    [
      "Numéro", "Date", "Heure", "Statut", "Client", "Téléphone", "Email", "Compte", "Commune", "Adresse",
      "Articles", "Sous-total (DA)", "Livraison (DA)", "Réduction (DA)", "Code promo", "Total (DA)", "Monnaie", "Livreur", "Livrée le", "Motif refus/annulation",
    ],
    rows.map(({ o, courier, promo, items: it }) => [
      o.id,
      formatDate(o.createdAt.getTime()),
      formatTime(o.createdAt.getTime()),
      ORDER_STATUS_SHORT[o.status],
      o.contactName,
      formatPhone(o.contactPhone),
      o.email,
      o.userId ? "Oui" : "Invité",
      o.communeName,
      [o.street, o.building].filter(Boolean).join(", "),
      it,
      o.subtotal,
      o.deliveryFee,
      o.discount,
      promo,
      o.total,
      change[o.changePreference],
      courier,
      o.deliveredAt ? `${formatDate(o.deliveredAt.getTime())} ${formatTime(o.deliveredAt.getTime())}` : "",
      o.refusalReason ?? o.cancelReason,
    ]),
  );
}

export async function buildCustomersCsv(): Promise<string> {
  const count = sql<number>`(select count(*) from orders o where o.user_id = ${user.id})::int`;
  const delivered = sql<number>`(select coalesce(sum(o.total), 0) from orders o where o.user_id = ${user.id} and o.status = 'livree')::int`;
  const last = sql<Date | null>`(select max(o.created_at) from orders o where o.user_id = ${user.id})`;
  const rows = await getDb()
    .select({ u: user, count, delivered, last })
    .from(user)
    .where(isNull(user.deletedAt))
    .orderBy(desc(user.createdAt))
    .limit(MAX_EXPORT_ROWS);

  return toCsv(
    ["Prénom", "Nom", "Email", "Téléphone", "Inscrit le", "Commandes", "Total livré (DA)", "Dernière commande"],
    rows.map(({ u, count: n, delivered: d, last: l }) => {
      const [first = "", ...rest] = u.name.trim().split(/\s+/);
      return [
        u.firstName?.trim() || first,
        u.lastName?.trim() || rest.join(" "),
        u.email,
        u.phone ? formatPhone(u.phone) : "",
        formatDate(u.createdAt.getTime()),
        Number(n),
        Number(d),
        l ? formatDate(new Date(l).getTime()) : "",
      ];
    }),
  );
}
