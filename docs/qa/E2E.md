# Storefront e2e suite: how to run it

Design: `TEST_PLAN.md` Part B. Owner decision 2026-11-29 (reverses the 2026-11-24 "no automated tests" decision). The suite never touches the dev database.

## One-time setup (fresh machine)
1. `corepack pnpm install`, then `corepack pnpm exec playwright install chromium`.
2. Create a **separate Neon branch** for tests. Copy `.env.test.example` to `.env.test.local` (git-ignored by the `.env*` pattern) and fill in its two connection strings. Keep `E2E_TEST_DATABASE=yes`.
3. `corepack pnpm e2e`.

`e2e/support/env.ts` refuses to run when `.env.test.local` is missing, when `E2E_TEST_DATABASE` is not `yes`, or when the database host equals the one in `.env.local`. Values from `.env.test.local` are injected into the web server and the setup scripts; Next never overrides variables that are already set, so `.env.local` cannot leak in.

## Commands
| Command | What it does |
|---|---|
| `corepack pnpm e2e` | Assertions, blocking. Projects `desktop` (1440), `tablet` (768), `mobile` (Pixel 7), `mobile-small` (320). Builds and starts the production server on `E2E_PORT` (default 3200). |
| `corepack pnpm e2e:audit` | Audit specs (`e2e/audit/**`): findings, never failures. Desktop and phone. |
| `corepack pnpm e2e:ui` | Playwright UI mode on desktop. |
| `E2E_DEV=1 corepack pnpm e2e` | Same, on `next dev`. Needed by every spec that signs in as staff. |
| `E2E_ENV_FILE=<path> …` | Use another env file (the guards still apply). |

## What the setup does
`e2e/support/global-setup.ts`: guard → `db:migrate` on the test branch → `db:seed` → **test hours: open 24 h every day** (`00:00`→`00:00` means "past midnight", so a full day), no closures, ordering not paused. The one closed-state spec calls `closeNow()` and restores `openAllDay()` in a `finally`. `resetOrders()` (documented `db:seed -- --reset-orders`) is for lifecycle specs, which run serially.

## Fixtures (`e2e/support/fixtures.ts`)
- `test` (use instead of `@playwright/test`): an **auto fixture fails any test** that saw an unallowed console error or warning (hydration included), uncaught exception, failed request or 4xx/5xx response. Allowlist: `console-allowlist.ts`, one reason per entry. A spec that forces an error on purpose calls `issues.ignoreHttp(/pattern/)`.
- `asCustomer(browser, email?, password?)`: signed-in context (demo customer by default). Better Auth allows 10 sign-ins per minute per IP: reuse contexts.
- `asStaff(browser, role)`: dev staff login. **Dev server only** (see below). `requireDevServer(test)` skips the spec on a production build.
- `cartWith(page, lines)`, `placeGuestOrder(page)`, `postCourierPosition(request, orderId, point?)`, plus Algerian test data in `data.ts` (phone formats, seeded slugs and accounts).
- Turnstile: always-pass test keys in `.env.test.example`; swap in the always-fail pair for the `CAPTCHA_FAILED` specs.
- Email: Resend is unset, the server logs links (`[auth] (dev) password reset link: …`). Tests read them from the server output of the dev server.

## Known design constraints (read before writing specs)
1. **Staff sessions need `E2E_DEV=1`.** Production builds force `ALLOW_DEV_STAFF_LOGIN` off (a deliberate security rule), so `asStaff()` cannot work against `next start`. Customer and guest specs run on the production build; lifecycle specs (manager, kitchen, courier) need the dev server. A production-safe alternative would be inserting a Better Auth session row for a staff user directly in the test branch: not built, needs the owner's approval because it touches authentication.
2. **Rate limits** are real: sign-in 8 per 10 min per IP and email (+ Better Auth's 10 per minute per IP), reset 3 per hour, placeOrder 5 per 10 min per guest IP, handover 5 wrong codes lock the order for 15 min. Specs must reuse sessions and not assume a fresh limiter.
3. **Maps:** `NEXT_PUBLIC_MAPTILER_KEY` is empty in the test env, so the marker glide cannot be asserted; only the API position and the static fallback.
4. **Not coverable here:** real phone GPS with the screen off, Safari/iOS, real OAuth, real Resend delivery, real Turnstile, Vercel cache behaviour across instances.

## Production build needs Upstash
`next start` refuses to run without `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` (`lib/server/env.ts` is fail-closed in production): sign-in and guest orders answer HTTP 500. The owner's dev environment has no Upstash yet, so on 2026-11-30 the whole suite was run with `E2E_DEV=1 corepack pnpm e2e` (`next dev`, in-memory rate limits, staff specs included). Add a real Upstash database to `.env.test.local` to run on a production build.

## Database
By owner decision (2026-11-30) the suite may run on the dev Neon database: `.env.test.local` then sets `E2E_ALLOW_DEV_DATABASE=yes`, which disables the host guard in `env.ts`. A separate Neon branch (default, no override) is still safer. The suite creates throwaway accounts (`e2e.*`), places orders and rewrites opening hours.

## Stale dev cache
Never run `next build` while a dev cache exists and then reuse the dev server: on 2026-12-02 pages reloaded in a loop (hydration errors, "execution context was destroyed"). If a dev run behaves strangely, stop every node process, `rm -rf .next/dev`, restart.

## Test-only cache switch
Cached reads (settings, catalogue, zones, home content, promo showcase, one product) last up to an hour, so a raw SQL change in a spec would not show. `bustCaches(...)` in `e2e/support/cache.ts` calls `POST /api/test/revalidate`, which exists only when the server runs with `E2E_TEST_HOOKS=true` (forced false in production by `lib/server/env.ts`) and needs `Authorization: Bearer $CRON_SECRET`. `global-setup.ts` calls it after its SQL reset.

## Faster iteration
`corepack pnpm exec tsx e2e/support/serve.ts` starts `next dev` on the test port with the test env; then `E2E_REUSE=1 E2E_DEV=1 corepack pnpm exec playwright test e2e/flows --project=desktop` skips the server start. Playwright wipes `e2e/.output` at each run: copy `e2e/.output/audit` first if you want to keep audit JSON.

## Status
See `docs/qa/E2E_REPORT.md` for the latest run and the findings.
