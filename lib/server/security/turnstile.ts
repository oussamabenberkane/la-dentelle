import "server-only";
import { env } from "../env";

/**
 * Cloudflare Turnstile server-side validation (`siteverify`).
 *
 * - Production: `TURNSTILE_SECRET_KEY` is required (env.ts throws when missing); any failure of the
 *   check (network, timeout, malformed response) counts as "not verified": fail closed.
 * - Development without a key: Cloudflare's documented DUMMY secret is used, which accepts any
 *   token, so the widget rendered with the dummy site key `1x00000000000000000000AA` works offline
 *   of any account. Never reachable in production (the branch is guarded by NODE_ENV).
 *
 * Dummy keys (https://developers.cloudflare.com/turnstile/troubleshooting/testing/):
 *   site `1x00000000000000000000AA` (always passes) · secret `1x0000000000000000000000000000000AA`
 *   site `2x00000000000000000000AB` (always fails)  · secret `2x0000000000000000000000000000000AA`
 */

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const DEV_PASS_SECRET = "1x0000000000000000000000000000000AA";

function resolveSecret(): string | null {
  const configured = env.TURNSTILE_SECRET_KEY;
  if (configured) return configured;
  return process.env.NODE_ENV === "production" ? null : DEV_PASS_SECRET;
}

export async function verifyTurnstile(token: string | null | undefined, ip?: string): Promise<boolean> {
  if (!token || token.length > 4096) return false;
  let secret: string | null;
  try {
    secret = resolveSecret();
  } catch {
    return false;
  }
  if (!secret) return false;

  const body = new URLSearchParams({ secret, response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);
  try {
    const res = await fetch(SITEVERIFY, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (!res.ok) return false;
    const json = (await res.json()) as { success?: boolean };
    return json.success === true;
  } catch (err) {
    console.error("[turnstile] verification failed:", err instanceof Error ? err.message : err);
    return false;
  }
}
