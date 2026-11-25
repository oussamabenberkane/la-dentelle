import "server-only";

/**
 * Client IP from request headers. On Vercel `x-real-ip` / `x-forwarded-for` are set by the platform
 * (a client-supplied value is overwritten), so they are trusted there. Elsewhere (local dev) they may
 * be absent: callers get "unknown", which still rate-limits (all unknown clients share one bucket).
 */
export function getClientIp(h: Headers): string {
  const real = h.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "unknown";
}
