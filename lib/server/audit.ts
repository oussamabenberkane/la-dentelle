import "server-only";
import { createHmac } from "node:crypto";
import { and, count, desc, eq, gte, inArray, lte, type SQL } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { auditLog, staffMembers } from "@/db/schema";
import { getDb, type Db, type Tx } from "./db";
import { env } from "./env";
import { requireStaff } from "./auth/dal";
import { getClientIp } from "./security/ip";

/**
 * Append-only audit trail of admin mutations.
 *
 *   await writeAudit({ actor: staffViewer, action: "product.update", entity: "product", entityId: id, diff })
 *
 * Pass `tx` to write the row in the same transaction as the mutation. Secrets are stripped from `diff`
 * (passwords, tokens, secrets, handover/OTP codes, cookies) and the caller's IP is stored only as a
 * keyed hash. Never put full personal data in `diff`: reference ids instead.
 */

export type AuditActor = { staff: { id: string } } | null;

export type AuditEntry = {
  /** The staff viewer, or null for a system action. */
  actor: AuditActor;
  /** e.g. `product.update`, `order.accept`, `staff.invite`. */
  action: string;
  /** e.g. `product`, `order`, `staff_member`. */
  entity: string;
  entityId?: string | null;
  diff?: Record<string, unknown> | null;
  /** Write inside the caller's transaction. */
  tx?: Db | Tx;
};

const SECRET_KEY = /(pass(word)?|secret|token|handover|otp|authorization|cookie|api[-_]?key|hash)/i;
const MAX_STRING = 500;
const MAX_DEPTH = 5;

export function sanitizeDiff(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (typeof value === "string") return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Date) return value.toISOString();
  if (depth >= MAX_DEPTH) return "[…]";
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => sanitizeDiff(v, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SECRET_KEY.test(k) ? "[masqué]" : sanitizeDiff(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

async function hashedCallerIp(): Promise<string | null> {
  try {
    const ip = getClientIp(await headers());
    if (ip === "unknown") return null;
    return createHmac("sha256", env.BETTER_AUTH_SECRET).update(`audit-ip:${ip}`).digest("hex").slice(0, 32);
  } catch {
    return null; // outside a request (script, cron)
  }
}

export async function writeAudit(entry: AuditEntry): Promise<void> {
  const db = entry.tx ?? getDb();
  await db.insert(auditLog).values({
    actorStaffId: entry.actor?.staff.id ?? null,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId ?? null,
    diff: entry.diff ? (sanitizeDiff(entry.diff) as Record<string, unknown>) : null,
    ipHash: await hashedCallerIp(),
  });
}

// ---------------------------------------------------------------- reads (audit:read)

export const AuditQuerySchema = z.object({
  page: z.number().int().min(1).max(10_000).default(1),
  pageSize: z.number().int().min(1).max(100).default(50),
  action: z.string().trim().max(80).optional(),
  entity: z.string().trim().max(80).optional(),
  /** Any of these entities (filter groups). */
  entities: z.array(z.string().trim().max(80)).max(10).optional(),
  actorStaffId: z.uuid().optional(),
  /** Epoch ms bounds (inclusive). */
  from: z.number().int().optional(),
  to: z.number().int().optional(),
});
export type AuditQuery = z.input<typeof AuditQuerySchema>;

export interface AuditEntryDTO {
  id: string;
  at: number;
  action: string;
  entity: string;
  entityId: string | null;
  actor: { id: string; displayName: string } | null;
  diff: Record<string, unknown> | null;
}

export interface AuditPageDTO {
  entries: AuditEntryDTO[];
  total: number;
  page: number;
  pageSize: number;
}

/** Newest first. Throws `AuthError` unless the viewer holds `audit:read`. */
export async function listAuditLog(query: AuditQuery = {}): Promise<AuditPageDTO> {
  await requireStaff("audit:read");
  const q = AuditQuerySchema.parse(query);
  const conds: SQL[] = [];
  if (q.action) conds.push(eq(auditLog.action, q.action));
  if (q.entity) conds.push(eq(auditLog.entity, q.entity));
  if (q.entities?.length) conds.push(inArray(auditLog.entity, q.entities));
  if (q.actorStaffId) conds.push(eq(auditLog.actorStaffId, q.actorStaffId));
  if (q.from !== undefined) conds.push(gte(auditLog.at, new Date(q.from)));
  if (q.to !== undefined) conds.push(lte(auditLog.at, new Date(q.to)));
  const where = conds.length ? and(...conds) : undefined;

  const db = getDb();
  const [rows, [totalRow]] = await Promise.all([
    db
      .select({
        id: auditLog.id,
        at: auditLog.at,
        action: auditLog.action,
        entity: auditLog.entity,
        entityId: auditLog.entityId,
        diff: auditLog.diff,
        actorId: staffMembers.id,
        actorName: staffMembers.displayName,
      })
      .from(auditLog)
      .leftJoin(staffMembers, eq(auditLog.actorStaffId, staffMembers.id))
      .where(where)
      .orderBy(desc(auditLog.at))
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize),
    db.select({ n: count() }).from(auditLog).where(where),
  ]);

  return {
    entries: rows.map((r) => ({
      id: r.id,
      at: r.at.getTime(),
      action: r.action,
      entity: r.entity,
      entityId: r.entityId,
      actor: r.actorId ? { id: r.actorId, displayName: r.actorName ?? "" } : null,
      diff: r.diff,
    })),
    total: totalRow?.n ?? 0,
    page: q.page,
    pageSize: q.pageSize,
  };
}
