import "server-only";
import { sql, type AnyColumn, type SQL } from "drizzle-orm";
import { updateTag } from "next/cache";
import type { CacheTag } from "@/lib/contracts/cache-tags";
import type { Permission } from "@/lib/contracts/permissions";
import { requireStaff, type StaffViewer } from "../auth/dal";
import { AuthError, isAuthError } from "../auth/errors";
import "./zod-locale";

/**
 * Small helpers shared by the CATALOGUE actions (catalogue, content, settings, zones).
 * Not a "use server" file: nothing here is a callable entry point.
 */

/**
 * `updateTag` for every distinct tag (Server Actions only: read-your-own-writes). Tag names come only
 * from `lib/contracts/cache-tags.ts`; the `CacheTag` type enforces it.
 */
export function invalidate(tags: Iterable<CacheTag>): void {
  for (const tag of new Set(tags)) updateTag(tag);
}

/** SQLSTATE of a Postgres error, looking through Drizzle's `cause` wrapping. */
export function pgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

export const isUniqueViolation = (error: unknown): boolean => pgErrorCode(error) === "23505";
export const isForeignKeyViolation = (error: unknown): boolean => pgErrorCode(error) === "23503";

/**
 * `CASE id WHEN … THEN 0 WHEN … THEN 1 END`: assigns each id its position in one UPDATE
 * (`set({ sort: orderCase(table.id, ids) }).where(inArray(table.id, ids))`).
 */
export function orderCase(idColumn: AnyColumn, ids: readonly string[]): SQL {
  const whens = sql.join(
    ids.map((id, position) => sql`when ${id} then ${position}::int`),
    sql` `,
  );
  return sql`case ${idColumn} ${whens} end`;
}

/**
 * `{ field: { from, to } }` for the keys whose JSON value differs: the compact diff stored in the
 * audit log (the audit writer masks secrets and truncates long strings).
 */
export function changedFields(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): Record<string, { from: unknown; to: unknown }> {
  const out: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of Object.keys(after)) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) out[key] = { from: before[key] ?? null, to: after[key] };
  }
  return out;
}

/**
 * Staff member holding AT LEAST ONE of the permissions (e.g. `settings:write` or `orders:accept` for
 * the pause switch). Not signed in → `UNAUTHENTICATED` straight away; signed in without any of
 * them → `FORBIDDEN`.
 */
export async function requireAnyStaff(...permissions: [Permission, ...Permission[]]): Promise<StaffViewer> {
  let forbidden: AuthError | null = null;
  for (const permission of permissions) {
    try {
      return await requireStaff(permission);
    } catch (error) {
      if (isAuthError(error) && error.code === "FORBIDDEN") {
        forbidden ??= error;
        continue;
      }
      throw error;
    }
  }
  throw forbidden ?? new AuthError("FORBIDDEN");
}

/** True when `viewer` holds `permission` (no throw), for conditional extra checks inside an action. */
export function holds(viewer: StaffViewer, permission: Permission): boolean {
  return viewer.staff.permissions.includes(permission);
}
