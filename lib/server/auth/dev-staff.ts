import "server-only";
import { and, eq } from "drizzle-orm";
import { createAuthEndpoint, APIError } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import type { BetterAuthPlugin } from "better-auth";
import { z } from "zod";
import { staffMembers, user as userTable } from "@/db/schema";
import { getDb } from "../db";
import { DEV_STAFF_DOMAIN, isDevStaffLoginAllowed } from "./staff";

/**
 * DEVELOPMENT-ONLY staff sign-in by email (no password, no Google): `POST /api/auth/dev-staff/sign-in`
 * with `{ "email": "manager@dev.local" }`.
 *
 * It is impossible to enable in production:
 *  1. `getAuth()` only registers this plugin when `isDevStaffLoginAllowed()` is true
 *     (NODE_ENV === "development" AND ALLOW_DEV_STAFF_LOGIN=true; env.ts forces false in production);
 *  2. the endpoint re-checks the same gate on every call and fails closed (404);
 *  3. only an ACTIVE allowlisted `@dev.local` address can sign in this way;
 *  4. like the regular Better Auth endpoints it refuses a cross-site browser request: an `Origin` header that is
 *     not the site's own (or a trusted origin) answers 403, and so does `Sec-Fetch-Site: cross-site`.
 */
/** Refuses cross-site browser requests (CSRF). Requests without an Origin header (scripts, curl) are not browser requests. */
function assertSameSite(headers: Headers | undefined, baseURL: string, trusted: string[]): void {
  const origin = headers?.get("origin");
  if (origin && origin !== "null") {
    let own = "";
    try {
      own = new URL(baseURL).origin;
    } catch {
      own = "";
    }
    if (origin !== own && !trusted.includes(origin)) throw new APIError("FORBIDDEN", { message: "Origine non autorisée." });
  } else if (origin === "null") {
    throw new APIError("FORBIDDEN", { message: "Origine non autorisée." });
  }
  if (headers?.get("sec-fetch-site") === "cross-site") throw new APIError("FORBIDDEN", { message: "Origine non autorisée." });
}

export function devStaffLogin(): BetterAuthPlugin {
  return {
    id: "dev-staff-login",
    endpoints: {
      devStaffSignIn: createAuthEndpoint(
        "/dev-staff/sign-in",
        { method: "POST", body: z.object({ email: z.string().max(254) }) },
        async (ctx) => {
          if (!isDevStaffLoginAllowed()) throw new APIError("NOT_FOUND", { message: "Not found" });
          assertSameSite(ctx.request?.headers ?? ctx.headers, ctx.context.baseURL, ctx.context.trustedOrigins);
          const email = ctx.body.email.trim().toLowerCase();
          if (!email.endsWith(DEV_STAFF_DOMAIN)) {
            throw new APIError("FORBIDDEN", { message: "Seuls les comptes de développement @dev.local sont acceptés." });
          }
          const db = getDb();
          const [staff] = await db
            .select()
            .from(staffMembers)
            .where(and(eq(staffMembers.email, email), eq(staffMembers.active, true)))
            .limit(1);
          if (!staff) throw new APIError("FORBIDDEN", { message: "Ce compte de développement n'existe pas ou est désactivé." });

          let [existing] = await db.select().from(userTable).where(eq(userTable.email, email)).limit(1);
          if (!existing) {
            const id = ctx.context.generateId({ model: "user" });
            if (!id) throw new APIError("INTERNAL_SERVER_ERROR", { message: "Could not generate an id" });
            [existing] = await db
              .insert(userTable)
              .values({ id, email, name: staff.displayName, firstName: staff.displayName, emailVerified: true })
              .returning();
          } else if (!existing.emailVerified) {
            [existing] = await db.update(userTable).set({ emailVerified: true }).where(eq(userTable.id, existing.id)).returning();
          }
          await db.update(staffMembers).set({ userId: existing.id }).where(eq(staffMembers.id, staff.id));

          const session = await ctx.context.internalAdapter.createSession(existing.id);
          await setSessionCookie(ctx, { session, user: existing });
          return ctx.json({ ok: true as const, role: staff.role });
        },
      ),
    },
  } satisfies BetterAuthPlugin;
}
