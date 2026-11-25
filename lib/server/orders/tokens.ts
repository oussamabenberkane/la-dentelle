import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { env } from "../env";

/**
 * Order ids, handover codes and guest tracking tokens.
 *
 * Guest token: an unguessable link secret derived as HMAC-SHA256(GUEST_TOKEN_SECRET, "guest-link:<orderId>").
 * Only its hash (a second keyed HMAC, same convention as the seed: hex HMAC-SHA256(secret, token)) is
 * stored in `orders.guest_token_hash`. Deriving the token (instead of drawing random bytes) lets the
 * status emails sent later re-build the tokenized link without storing the raw token anywhere; a leaked
 * database alone reveals nothing, the server secret is needed. Claiming the order nulls the hash,
 * which invalidates the link. Tokens of seeded orders (random) still verify: verification only
 * compares hashes.
 */

export function generateOrderId(): string {
  return `LD-${String(randomInt(0, 100_000)).padStart(5, "0")}`;
}

/** 4 digits, from the CSPRNG (the courier must be told it to deliver). */
export function generateHandoverCode(): string {
  return String(randomInt(1000, 10_000));
}

export function deriveGuestToken(orderId: string): string {
  return createHmac("sha256", env.GUEST_TOKEN_SECRET).update(`guest-link:${orderId}`).digest("base64url");
}

export function hashGuestToken(token: string): string {
  return createHmac("sha256", env.GUEST_TOKEN_SECRET).update(token).digest("hex");
}

/** Constant-time comparison of two strings of any length. */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHmac("sha256", "ld-compare").update(a).digest();
  const hb = createHmac("sha256", "ld-compare").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/** True when `token` matches the stored hash (null hash = no guest link). */
export function verifyGuestToken(token: string | null | undefined, storedHash: string | null): boolean {
  if (!token || !storedHash) return false;
  return safeEqual(hashGuestToken(token), storedHash);
}

export function trackingPathFor(orderId: string, guestToken?: string | null): string {
  const base = `/suivi?id=${encodeURIComponent(orderId)}`;
  return guestToken ? `${base}&t=${encodeURIComponent(guestToken)}` : base;
}
