import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { cacheLife } from "next/cache";
import type { StaffRole } from "@/lib/contracts/enums";
import { permissionsOf, type Permission } from "@/lib/contracts/permissions";
import { getAuth } from "./auth";
import { AuthError } from "./errors";
import { resolveActiveStaff } from "./staff";

/**
 * Data Access Layer: the ONLY place that turns a session cookie into an identity and a set of rights.
 * Every Server Action and Route Handler calls it (proxy.ts is just an optimistic redirect).
 *
 * - `getViewer()`   display reads (RSC, behind <Suspense>): private-cached, uses the session cookie
 *                   cache, returns `null` when signed out. NOT for authorization.
 * - `requireCustomer()` / `requireStaff(permission)`: authorization. They bypass every cache: the
 *                   session is validated against the database and the staff allowlist row is re-read,
 *                   so a deactivation or a deleted account is effective on the very next call.
 *                   They throw `AuthError` (`UNAUTHENTICATED` | `FORBIDDEN`); actions convert it with
 *                   `authErrorToResult`.
 * Only narrow DTOs leave this module, never the raw session or user row.
 */

export type StaffInfo = {
  /** `staff_members.id` (what orders, audit rows and courier assignments reference). */
  id: string;
  role: StaffRole;
  permissions: Permission[];
  displayName: string;
};

export type Viewer = {
  userId: string;
  /** "staff" when the user's email is on the active allowlist, else "customer". */
  kind: "customer" | "staff";
  firstName: string;
  staff?: StaffInfo;
};

export type CustomerViewer = Viewer & {
  lastName: string;
  email: string;
  /** 9 national digits, null for a social sign-up that has not given one yet. */
  phone: string | null;
};

export type StaffViewer = CustomerViewer & { kind: "staff"; staff: StaffInfo };

type SessionUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  deletedAt?: Date | string | null;
};

async function readSessionUser(fresh: boolean): Promise<SessionUser | null> {
  // Read the request first: during prerender this is the dynamic boundary that defers the page to
  // request time, so `getAuth()` (which validates env vars) never runs while building.
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({
    headers: requestHeaders,
    query: fresh ? { disableCookieCache: true } : undefined,
  });
  const user = session?.user as SessionUser | undefined;
  if (!user || user.deletedAt) return null;
  return user;
}

async function buildViewer(fresh: boolean): Promise<CustomerViewer | null> {
  const user = await readSessionUser(fresh);
  if (!user) return null;
  const staff = await resolveActiveStaff({ id: user.id, email: user.email, emailVerified: Boolean(user.emailVerified) });
  const [fallbackFirst = "", ...rest] = user.name.trim().split(/\s+/);
  const base: CustomerViewer = {
    userId: user.id,
    kind: staff ? "staff" : "customer",
    firstName: user.firstName?.trim() || fallbackFirst,
    lastName: user.lastName?.trim() || rest.join(" "),
    email: user.email,
    phone: user.phone ?? null,
  };
  if (staff) {
    base.staff = { id: staff.id, role: staff.role, permissions: permissionsOf(staff.role), displayName: staff.displayName };
  }
  return base;
}

/** One validated read per request (deduplicated), never served from a cache. */
const freshViewer = cache(() => buildViewer(true));

/** Narrow public shape of a viewer (what a page may pass to a client component). */
function toViewer(v: CustomerViewer): Viewer {
  return { userId: v.userId, kind: v.kind, firstName: v.firstName, ...(v.staff ? { staff: v.staff } : {}) };
}

/**
 * Who is looking at this page, for display. Call it inside a component rendered under <Suspense>
 * (never at the top level of a layout). The result is cached privately for this browser only, keyed
 * by its cookies: signing in or out changes the key.
 */
export async function getViewer(): Promise<Viewer | null> {
  "use cache: private";
  cacheLife({ stale: 60, revalidate: 120, expire: 300 });
  const viewer = await buildViewer(false);
  return viewer ? toViewer(viewer) : null;
}

/** Any signed-in account (a staff member is also a customer of their own account). */
export async function requireCustomer(): Promise<CustomerViewer> {
  const viewer = await freshViewer();
  if (!viewer) throw new AuthError("UNAUTHENTICATED");
  return viewer;
}

/** Active staff member holding `permission` (re-reads the allowlist row on every call). */
export async function requireStaff(permission: Permission): Promise<StaffViewer> {
  const viewer = await freshViewer();
  if (!viewer) throw new AuthError("UNAUTHENTICATED");
  assertCan(viewer, permission);
  return viewer as StaffViewer;
}

/** For mixed pages that already hold a viewer: throws unless it is staff with `permission`. */
export function assertCan(viewer: Viewer | null | undefined, permission: Permission): asserts viewer is Viewer & { kind: "staff"; staff: StaffInfo } {
  if (!viewer) throw new AuthError("UNAUTHENTICATED");
  if (!viewer.staff) throw new AuthError("FORBIDDEN", "Cet espace est réservé à l'équipe du restaurant.");
  if (!viewer.staff.permissions.includes(permission)) throw new AuthError("FORBIDDEN");
}

/** Non-throwing check for UI branching (`true` only for staff holding the permission). */
export function can(viewer: Viewer | null | undefined, permission: Permission): boolean {
  return Boolean(viewer?.staff?.permissions.includes(permission));
}
