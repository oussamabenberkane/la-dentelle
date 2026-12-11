import { and, eq, isNull } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { account, user } from "@/db/schema";
import { getAuth } from "@/lib/server/auth/auth";
import { safeNextPath } from "@/lib/server/auth/next-path";
import { getDb } from "@/lib/server/db";

/** Finish an authenticated link using Google's verified identity, without another OAuth sign-in. */
export async function GET(request: NextRequest) {
  const rawNext = safeNextPath(request.nextUrl.searchParams.get("next"), "/admin");
  const next = rawNext === "/admin" || rawNext.startsWith("/admin/") ? rawNext : "/admin";
  const failure = new URL("/admin/connexion", request.url);
  failure.searchParams.set("error", "account_not_linked");
  failure.searchParams.set("next", next);
  const auth = getAuth();

  try {
    const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
    if (!session) return NextResponse.redirect(failure);
    // accountInfo resolves an account belonging to this session and fetches its identity from Google.
    // Neither query parameters nor the password session alone can establish verified email ownership.
    const [google] = await getDb().select({ id: account.id, accountId: account.accountId }).from(account)
      .where(and(eq(account.userId, session.user.id), eq(account.providerId, "google"))).limit(1);
    if (!google) return NextResponse.redirect(failure);
    const info = await auth.api.accountInfo({ headers: request.headers, query: { accountId: google.id } });
    if (!info.user.emailVerified || String(info.user.id) !== google.accountId || info.user.email?.toLowerCase() !== session.user.email.toLowerCase()) {
      return NextResponse.redirect(failure);
    }
    await getDb().update(user).set({ emailVerified: true }).where(and(
      eq(user.id, session.user.id), eq(user.email, session.user.email), isNull(user.deletedAt),
    ));
    const response = NextResponse.redirect(new URL(next, request.url));
    // Discard the password session's stale user snapshot; keep the authenticated session token.
    const cacheName = (await auth.$context).authCookies.sessionData.name;
    for (const cookie of request.cookies.getAll()) {
      if (cookie.name === cacheName || cookie.name.startsWith(`${cacheName}.`)) response.cookies.delete(cookie.name);
    }
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    return NextResponse.redirect(failure);
  }
}
