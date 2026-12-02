import "server-only";
import { z } from "zod";

/**
 * Server environment. The ONLY module that reads `process.env` for server secrets.
 *
 * Lazy by design: each variable is validated the first time it is read (`env.DATABASE_URL`), then
 * cached. `next build` therefore never fails on a variable that no prerendered route touches, and
 * an error names the missing variable (never its value).
 *
 * Variables marked "prod" are optional in development and required when NODE_ENV=production.
 * `NEXT_PUBLIC_*` browser variables are read where they are used (Next inlines them at build time);
 * only NEXT_PUBLIC_SITE_URL is mirrored here, for absolute links in emails and redirects.
 *
 * Tooling (drizzle.config.ts, db/seed) reads DATABASE_URL itself through `@next/env`: this module
 * imports `server-only`, which throws outside Next's server bundle.
 */

const isProd = process.env.NODE_ENV === "production";

/** Required in production, optional otherwise. */
const prod = <T extends z.ZodType>(schema: T) => (isProd ? schema : schema.optional());

const secret = (min = 32) => z.string().min(min, `must be at least ${min} characters`);

const shape = {
  // ---- Database (Neon) ----
  /** Pooled connection string used at runtime. */
  DATABASE_URL: z.string().min(1),
  /** Direct (unpooled) string, used by drizzle-kit migrations when set. */
  DATABASE_URL_UNPOOLED: z.string().min(1).optional(),

  // ---- Better Auth ----
  BETTER_AUTH_SECRET: secret(32),
  BETTER_AUTH_URL: z.url(),
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),

  // ---- Staff bootstrap ----
  /** Email of the first owner (inserted in `staff_members` by the seed / first login). */
  OWNER_EMAIL: prod(z.email()),
  /** Dev-only email staff login. Always false in production, whatever the variable says. */
  ALLOW_DEV_STAFF_LOGIN: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => !isProd && v === "true"),
  /** Test-only cache-busting route (/api/test/revalidate, used by the e2e suite). Always false in production. */
  E2E_TEST_HOOKS: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => !isProd && v === "true"),

  // ---- Email (Resend) ----
  RESEND_API_KEY: prod(z.string().min(1)),
  EMAIL_FROM: prod(z.string().min(3)),

  // ---- Uploads (Vercel Blob) ----
  BLOB_READ_WRITE_TOKEN: prod(z.string().min(1)),

  // ---- Rate limiting (Upstash Redis) ----
  UPSTASH_REDIS_REST_URL: prod(z.url()),
  UPSTASH_REDIS_REST_TOKEN: prod(z.string().min(1)),

  // ---- Anti-bot (Cloudflare Turnstile) ----
  TURNSTILE_SECRET_KEY: prod(z.string().min(1)),

  // ---- Tokens / cron ----
  /** HMAC key for guest tracking tokens. */
  GUEST_TOKEN_SECRET: secret(32),
  /** Bearer secret Vercel Cron sends to /api/cron/*. */
  CRON_SECRET: prod(secret(16)),

  // ---- Public (mirrored for server use) ----
  NEXT_PUBLIC_SITE_URL: prod(z.url()).transform((v) => v ?? "http://localhost:3000"),
} satisfies Record<string, z.ZodType>;

export type Env = { [K in keyof typeof shape]: z.output<(typeof shape)[K]> };

const cache = new Map<string, unknown>();

function read<K extends keyof Env>(key: K): Env[K] {
  if (cache.has(key)) return cache.get(key) as Env[K];
  const raw = process.env[key];
  // An empty string in .env (`KEY=`) means "unset".
  const parsed = (shape[key] as z.ZodType).safeParse(raw === "" ? undefined : raw);
  if (!parsed.success) {
    const why = parsed.error.issues[0]?.message ?? "invalid";
    throw new Error(`Environment variable ${key} is missing or invalid (${why}). See .env.example.`);
  }
  cache.set(key, parsed.data);
  return parsed.data as Env[K];
}

function build(): Env {
  const out = {} as Env;
  for (const key of Object.keys(shape) as (keyof Env)[]) {
    Object.defineProperty(out, key, { enumerable: true, get: () => read(key) });
  }
  return out;
}

export const env: Env = build();
