import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, stripLocale } from "@/lib/i18n/config";

const isUnder = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/**
 * Two jobs (Next 16 `proxy`, formerly middleware):
 * 1. Language: pages live under `app/[lang]`; the cookie picks it and the URL is rewritten, so public
 *    URLs carry no prefix.
 * 2. Optimistic redirects ONLY: a signed-out visitor who asks for `/compte*` or `/admin*` is sent to the
 *    matching sign-in page with `?next=`. It checks that a session cookie EXISTS, never that it is valid
 *    (no database here). It is not a security boundary: every page, Server Action and Route Handler
 *    authorizes itself through `lib/server/auth/dal.ts`.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // A typed or shared `/ar/menu` switches the language and lands on the clean URL.
  const prefix = pathname.split("/")[1];
  if (isLocale(prefix)) {
    const url = request.nextUrl.clone();
    url.pathname = stripLocale(pathname);
    const response = NextResponse.redirect(url);
    response.cookies.set(LOCALE_COOKIE, prefix, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    return response;
  }

  const needsSession = (isUnder(pathname, "/compte") || isUnder(pathname, "/admin")) && !isUnder(pathname, "/admin/connexion");
  if (needsSession && !getSessionCookie(request)) {
    const url = request.nextUrl.clone();
    url.pathname = isUnder(pathname, "/admin") ? "/admin/connexion" : "/connexion";
    url.search = "";
    url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  const cookie = request.cookies.get(LOCALE_COOKIE)?.value;
  const url = request.nextUrl.clone();
  url.pathname = `/${isLocale(cookie) ? cookie : DEFAULT_LOCALE}${pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Pages only: not the API, Next internals, or files in `public/`.
  matcher: ["/((?!api/|_next/|.*\\..*).*)"],
};
