import "server-only";

/**
 * Sanitises a `?next=` value so a sign-in can only send the visitor to a page of this site (no open
 * redirect). Accepts a path like `/compte/commandes?x=1`; rejects absolute URLs, protocol-relative
 * `//host`, backslashes, control characters and the auth pages themselves (redirect loops).
 */
export function safeNextPath(next: string | null | undefined, fallback = "/compte"): string {
  if (!next) return fallback;
  const value = next.trim();
  if (value.length === 0 || value.length > 300) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;
  try {
    const parsed = new URL(value, "http://internal.invalid");
    if (parsed.origin !== "http://internal.invalid") return fallback;
    const path = parsed.pathname;
    if (path === "/connexion" || path.startsWith("/connexion/") || path === "/admin/connexion") return fallback;
    return `${path}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
