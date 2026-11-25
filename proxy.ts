import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Optimistic redirects ONLY (Next 16 `proxy`, formerly middleware): a signed-out visitor who asks for
 * `/compte*` or `/admin*` is sent to the matching sign-in page with `?next=`. It checks that a session
 * cookie EXISTS, never that it is valid (no database here). It is not a security boundary: every
 * page, Server Action and Route Handler authorizes itself through `lib/server/auth/dal.ts`.
 *
 * The matcher only lists the two protected areas, so `/menu`, assets, `_next` and `/api/*` never run it.
 */
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  if (pathname === "/admin/connexion" || pathname.startsWith("/admin/connexion/")) return NextResponse.next();

  const target = pathname === "/admin" || pathname.startsWith("/admin/") ? "/admin/connexion" : "/connexion";
  const url = request.nextUrl.clone();
  url.pathname = target;
  url.search = "";
  url.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/compte", "/compte/:path*", "/admin", "/admin/:path*"],
};
