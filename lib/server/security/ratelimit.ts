import "server-only";
import { Ratelimit, type Duration } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { env } from "../env";

/**
 * Named rate limits (sliding window). Callers pass a stable id: IP, IP + email, user id, order id…
 * Keep personal data out of ids where possible (an email goes in lowercase; Upstash keys are not
 * public, but they are readable in the Upstash console).
 *
 * - Production: Upstash Redis (`UPSTASH_REDIS_REST_*`, required by `lib/server/env.ts`).
 * - Development without Upstash env: in-memory fallback with a warning (per process only).
 * - If Upstash itself fails at runtime, the in-memory limiter answers instead (never fail open).
 */

export const RATE_LIMITS = {
  /** Sign-in attempts (per IP + email). */
  signin: { max: 8, window: "10 m" },
  /** Customer sign-up (per IP). */
  signup: { max: 5, window: "1 h" },
  /** Password-reset requests (per IP + email). */
  reset: { max: 3, window: "1 h" },
  /** Promo code checks (per user or IP). */
  promo: { max: 15, window: "10 m" },
  /** Order placement (per user or IP). */
  placeOrder: { max: 5, window: "10 m" },
  /** Handover-code attempts (per order + courier): the code has only 3–4 digits. */
  handover: { max: 5, window: "15 m" },
  /** Courier GPS posts (per courier): ~6 per minute expected. */
  courierPosition: { max: 20, window: "1 m" },
  /** Personal-data export (per user). */
  export: { max: 3, window: "1 h" },
} as const satisfies Record<string, { max: number; window: Duration }>;

export type RateLimitKey = keyof typeof RATE_LIMITS;

export type LimitResult = { ok: boolean; retryAfterSec: number };

const UNITS_MS: Record<string, number> = { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };

function windowMs(window: Duration): number {
  const [n, unit] = window.split(" ");
  return Number(n) * (UNITS_MS[unit] ?? 1000);
}

// ---------------------------------------------------------------- in-memory fallback

const hits = new Map<string, number[]>();
let warned = false;

function memoryLimit(key: RateLimitKey, id: string): LimitResult {
  const { max, window } = RATE_LIMITS[key];
  const span = windowMs(window);
  const now = Date.now();
  const bucket = `${key}:${id}`;
  const recent = (hits.get(bucket) ?? []).filter((t) => now - t < span);
  if (recent.length >= max) {
    hits.set(bucket, recent);
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((recent[0] + span - now) / 1000)) };
  }
  recent.push(now);
  hits.set(bucket, recent);
  // Keep the map from growing without bound in a long dev session.
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (v.every((t) => now - t >= span)) hits.delete(k);
  }
  return { ok: true, retryAfterSec: 0 };
}

// ---------------------------------------------------------------- Upstash

let redis: Redis | null | undefined;
const limiters = new Map<RateLimitKey, Ratelimit>();

function getRedis(): Redis | null {
  if (redis !== undefined) return redis;
  const url = env.UPSTASH_REDIS_REST_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    redis = new Redis({ url, token });
  } else {
    redis = null;
    if (!warned) {
      warned = true;
      console.warn("[ratelimit] UPSTASH_REDIS_REST_URL/TOKEN not set: using an in-memory limiter (development only).");
    }
  }
  return redis;
}

function getLimiter(key: RateLimitKey, client: Redis): Ratelimit {
  let l = limiters.get(key);
  if (!l) {
    const { max, window } = RATE_LIMITS[key];
    l = new Ratelimit({
      redis: client,
      limiter: Ratelimit.slidingWindow(max, window),
      prefix: `ld:rl:${key}`,
      analytics: false,
    });
    limiters.set(key, l);
  }
  return l;
}

/** Consumes one hit of the named limit for `id`. `ok: false` means "too many requests". */
export async function limit(key: RateLimitKey, id: string): Promise<LimitResult> {
  const client = getRedis();
  if (!client) return memoryLimit(key, id);
  try {
    const res = await getLimiter(key, client).limit(id);
    return { ok: res.success, retryAfterSec: res.success ? 0 : Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)) };
  } catch (err) {
    console.error(`[ratelimit] Upstash error on "${key}", using the in-memory limiter:`, err instanceof Error ? err.message : err);
    return memoryLimit(key, id);
  }
}

/** French message for a `RATE_LIMITED` result. */
export function rateLimitMessage(retryAfterSec: number): string {
  if (retryAfterSec >= 3600) return "Trop de tentatives. Réessayez dans environ une heure.";
  if (retryAfterSec >= 90) return `Trop de tentatives. Réessayez dans ${Math.ceil(retryAfterSec / 60)} minutes.`;
  return "Trop de tentatives. Patientez un instant avant de réessayer.";
}
