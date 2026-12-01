# QA_SECURITY report: La Dentelle backend + admin

Date: 2026-11-28 · Reviewer: QA_SECURITY (review-only, fixes under ORCHESTRATION §5.6) · Branch: `feat/backend-admin` (created at the then-HEAD of `main`; all earlier work was committed on `main`).

## 1. Verdict

**Not ready to ship yet, but close.** No critical finding. Authorization, price integrity, IDOR protection, status machine and rate limits all held under test. The one deploy blocker (the production build failed) is fixed. Three decisions remain for the owner (QA-02, QA-05, QA-07), and a large part of the brief's manual end-to-end run could **not** be done here (section 6).

Wave gating note: the status board says STOREFRONT_UI is `not started` and ADMIN_UI `in progress`, although both have commits. The board was not updated by those agents; this review audited the code as committed.

## 2. Findings

| ID | Sev | Area | Where | Reproduction / evidence | Impact | Suggested fix | Status |
|---|---|---|---|---|---|---|---|
| QA-01 | high | Build | `app/(admin)/admin/{carte,clients}/[id]/page.tsx` | `corepack pnpm build` → `blocking-prerender-client-hook` on `/admin/clients/[id]` | The app could not be built or deployed | Add `export const instant = false;` | **fixed** (ce6c10d) = CR-5 |
| QA-02 | medium | Rate limit | `lib/server/security/ratelimit.ts:108-115` | Read: on any Upstash error `limit()` answers from a per-process memory map | Brief requires fail-closed for auth and handover. On serverless each instance has its own map, so during an Upstash outage the 5-per-15-min handover limit and sign-in limit multiply by instance count. Not fail-open, but not closed | In production, for `signin`, `reset`, `signup`, `handover`: return a distinct "unavailable" result when Upstash errors, and have the 4 callers map it to `UNAVAILABLE`. Needs a small contract between callers, so not a §5.6 fix | open, **CR-7** |
| QA-03 | medium | Headers | `next.config.ts` | `curl -I` showed no `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, CSP | Clickjacking of `/admin`, MIME sniffing, referrer leakage of `/suivi?t=` tokens to third parties | Baseline headers added and verified on a production build. **CSP still missing** (needs a nonce design for Next inline scripts, MapLibre workers, Turnstile, MapTiler) | baseline **fixed** (31cb7fe); CSP open (owner decision) |
| QA-04 | low | server-only | 8 files in `lib/server` (availability, zod-locale, pricing, steps, describe, ordering-status, urls, normalize) | Script check: no `import "server-only"`; none imported by a client component | A future client import would silently bundle server code | Add the import | **fixed** (958e105) |
| QA-05 | low | Privacy | `lib/server/orders/queries.ts:21-26`, `tracking.ts` | Guest token is derived from the order id and never expires; link shows address, phone, email, lines (and the handover code while the order is live) | A forwarded email or shared URL exposes personal data indefinitely (until claimed) | Expire guest access N days after the order ends. Product decision | open, **CR-8** |
| QA-06 | low | Enumeration | `app/actions/account.ts:79-120` | Sign-up answers "already used" for a registered email or phone | Account existence can be probed (login and reset are enumeration-safe, tested) | Accepted trade-off, mitigated by Turnstile + 5/h per IP. Record as decision | info, owner to accept |
| QA-07 | low | IP trust | `lib/server/security/ip.ts` | Read: `x-real-ip` first, else leftmost `x-forwarded-for` | Off Vercel (or if `x-real-ip` is ever absent) the leftmost value is client-controlled, so IP-keyed limits (guest orders, sign-up) can be bypassed | Confirm against Vercel docs before launch that `x-real-ip` is always set and not client-overridable. Not verified here | open, unverified |
| QA-08 | low | Money | `lib/server/orders/pricing.ts:74-95` | Read: duplicate slugs are merged then silently clamped to 20; `placeOrderCore` ignores `warnings` | A tampered or buggy cart of 2×20 is charged for 20 with no error. Never charges *more* than the server price | Reject merged quantity > 20 in `placeOrderCore` | open |
| QA-09 | low | Defence in depth | `lib/server/reports/exports.ts` (`buildOrdersCsv`, `buildCustomersCsv`), `lib/server/account/queries.ts` (`loadCustomerProfile(userId)`) | Read: no internal auth; every current caller authorizes first | A future caller (e.g. a new Server Action) could expose personal data | `requireStaff("exports:read")` inside the two builders | open |
| QA-10 | low | Build noise | `/connexion`, `/menu/[slug]` | Build logs `[storefront] session read failed: ... "use cache: private" rejects ...` | Handled (signed-out shell), build succeeds; logs are alarming | Skip the session read during prerender | open |
| QA-11 | info | Convention | `auth/staff.ts:26`, `security/turnstile.ts:24`, `auth/email.ts:33`, `db/seed/*` | `process.env.NODE_ENV` and seed reads outside `env.ts` | Not secrets; breaks the "only env.ts" rule on paper | None needed | info |
| QA-12 | info | Client bundle | `.next/static` | 56 files scanned: **0 secret values**; 2 chunks contain the *names* `BETTER_AUTH_SECRET` / `BLOB_READ_WRITE_TOKEN` | They are library strings (Better Auth client env helper, `@vercel/blob` error text) | None | info |
| QA-13 | info | Dev env | uncommitted `lib/server/env.ts`, `.env.example`, `scripts/*` | Someone moved the default port 3100 → 3000 (not committed, not mine). `.env.local`'s `BETTER_AUTH_URL` is `:3000`, so a dev server on the documented `:3100` gets **403 on credential sign-in** (untrusted Origin) | Confusing local failures; CLAUDE.md still says 3100 | Pick one port and align CLAUDE.md, `.env.example`, `.env.local`, scripts | open (owner) |
| QA-14 | info | Open CRs | ORCHESTRATION §8 | CR-1 (export limit 3/h blocks a manager), CR-2, CR-3, CR-4, CR-6 still `open` | See §8 | | open |

Counts: critical 0 · high 1 (fixed) · medium 2 (1 baseline-fixed, 1 open) · low 7 (1 fixed, 6 open/accepted) · info 4.

## 3. Authorization matrix (tested)

Method: real HTTP against the dev server, 5 live sessions (signed-out, customer `amine.benali`, and dev staff manager / kitchen / courier), the 46 Server Action ids taken from the Next manifest. Payloads were non-mutating (junk or non-existent order `LD-00000`), so the code returned shows *which gate answered*. "Signed-out" was sent with a junk session cookie, because without a cookie `proxy.ts` redirects the POST before the action runs (the action itself was still shown to refuse: `UNAUTHENTICATED`).
Legend: **A** = authorized (reached validation / not-found) · **F** = `FORBIDDEN` · **U** = `UNAUTHENTICATED` · **pub** = public by design.

| Action(s) | Signed-out | Customer | Kitchen | Courier | Manager |
|---|---|---|---|---|---|
| `quoteCart`, `placeOrder`, `signUpCustomer` | pub (validation) | pub | pub | pub | pub |
| `toggleFavorite`, `mergeGuestFavorites`, `updateProfile`, `saveAddress`, `deleteAddress`, `setDefaultAddress`, `claimGuestOrder` | U | A | A | A | A |
| `deleteMyAccount` | U | A (needs typed `SUPPRIMER`) | refused (staff) | refused (staff) | refused (staff) |
| `acceptOrder`, `refuseOrder`, `advanceOrder` | U | F | A | F | A |
| `cancelOrder`, `assignCourier` | U | F | **F** | F | A |
| `pickUpOrder`, `deliverOrder` | U | F | F | A (assigned only, else F/409) | A (override) |
| `setOrderingPaused` | U | F | A | F | A |
| `setProductAvailability` | U | F | A | F | A |
| `upsertProduct`, `archiveProduct`, `restoreProduct`, `reorderProducts`, `upsert/delete/reorder` category + label | U | F | **F** | F | A |
| `saveHeroSlides`, `saveRibbon`, `saveHomeSections` | U | F | F | F | A |
| zones (3), settings except pause (5), promos (3) | U | F | F | F | A |
| `inviteStaff`, `updateStaffRole`, `setStaffActive` | U | F | F | F | **F** (owner only) |

Result: 43 of 46 actions return `UNAUTHENTICATED` signed-out; the other 3 are public by design. Every F/A cell matched `lib/contracts/permissions.ts`. **Owner** and **deactivated staff** were not tested through a session (see §6).

Route handlers (all tested): `/api/admin/feed` U/403/200/200/200 (anon/customer/kitchen/courier/manager) · `/api/admin/exports/orders.csv` U/403/403/403/200 · `/api/account/export` U/200 · `/api/courier/position` U/403/403/409/409 (unassigned order) · `/api/cron/purge-positions` 401 without secret, 401 with a wrong bearer, 200 with the secret.

IDOR (tested): tracking of a guest order with no token, a forged token, as another signed-in customer, and as staff → all `404`; account order read by a non-owner (incl. manager) → `404`, by the owner → `200`; `claimGuestOrder` with a forged token or on an already-owned order → `NOT_FOUND`; favourites and addresses take no user id (scoped by session in code).

## 4. Other tests run

All against the dev server and the Neon **dev** DB unless noted.

- **Money:** client-sent `unitPrice`, `price`, `name`, `lineTotal`, `total`, `deliveryFee`, `discount`, `subtotal` → quote subtotal unchanged (1 100 DA). Quantity 21, 0, −1, 1.5 and `"2"` → `VALIDATION`. A guest sending a promo code → refused.
- **Status machine:** skipping a step (`en_attente → prete`) → `CONFLICT`; two concurrent accepts of `LD-90101` → one `OK`, one `CONFLICT`; kitchen cancel and courier accept → `FORBIDDEN`.
- **Handover code:** 7 wrong codes as the assigned courier → 5 × `VALIDATION`, then `RATE_LIMITED` on the 6th and 7th.
- **Auth:** HttpOnly + `SameSite=Lax` cookies (dev, http); an attacker-chosen session cookie is not adopted at sign-in; wrong-password body identical for known and unknown email; reset body identical for known and unknown email; reset without Turnstile → 400; sign-in limiter tripped at attempt 7; foreign `Origin` on a Server Action → blocked; foreign `Origin` on Better Auth → 403 (production build).
- **Redirects:** `safeNextPath` unit-tested on the real module: `//evil.com`, absolute URLs, `javascript:`, control characters and the auth pages all fall back; `proxy.ts` sends signed-out `/compte` to `/connexion?next=`.
- **Production build (`next start -p 3200`):** headers present; dev-staff endpoint → **404**; cron without secret → 401. `.next/static` scan: 0 secret values (QA-12).
- **Code review:** every `lib/server` read and every action reviewed; staff management keeps the last owner and the `OWNER_EMAIL` account; uploads authorize per folder inside the token callback and are image-only; audit diffs mask secret-shaped keys; logs carry messages only (the dev-only reset-link log is gated on `NODE_ENV`).

Quality gates (real output): `corepack pnpm lint` → exit 0 · `corepack pnpm exec tsc --noEmit` → exit 0 · `corepack pnpm build` → exit 0 (after QA-01; failed before it).

## 5. Side effects on the dev DB

Tests changed demo data: order `LD-90101` is now `confirmee`; the handover limiter for `LD-84920` + Mehdi K. is locked for 15 min; the cron ran once; export/sign-in/reset counters were consumed. Restore with `corepack pnpm db:seed -- --reset-orders`. No production data was touched.

## 6. Not verified (and why)

- **The end-to-end run on three form factors** (customer phone → kitchen tablet → manager → courier phone, live GPS, print ticket at 80 mm, 320–1440 px overflow, console/hydration, focus and reduced-motion checks): not run in this session. ADMIN_OPS_UI reports having run the ops half; the storefront half is unreviewed.
- **Owner role** through a session (Google only; the dev login only accepts seeded `@dev.local` staff, and `owner@dev.local` is not one), **deactivated-staff** call, and `audit:read`.
- **Cache correctness after admin mutations on a production build:** staff cannot sign in to a production build (dev login is correctly 404). Relies on CATALOGUE's own production run (52/52). The Vercel multi-instance staleness question in §9 is still open.
- Concurrent placement with the **same promo**, sold-out and paused placement, guest placement + claim end to end, and brute-force on a fresh code: covered by ORDERS' PGlite harness and by code reading, not re-run over HTTP.
- Google OAuth, Resend delivery, real Turnstile (dummy keys only), Upstash (memory fallback only), Blob upload auth (503 first because no token in dev), `Secure`/`__Secure-` cookie flags over HTTPS, real phone and GPS, Vercel `x-real-ip` behaviour.

## 7. Open change requests

CR-1, CR-2, CR-3, CR-4, CR-6 (existing). New: **CR-7** fail-closed limiter (QA-02), **CR-8** guest link expiry (QA-05). CR-5 applied by QA (ce6c10d).

## 8. Fixes made (commits)

| Commit | Change |
|---|---|
| 958e105 | `fix(qa)`: `import "server-only"` in 8 `lib/server` modules |
| 31cb7fe | `fix(qa)`: baseline security response headers in `next.config.ts` |
| ce6c10d | `fix(qa)`: `export const instant = false` on `carte/[id]` and `clients/[id]` (CR-5) |

## 9. Deployment checklist for the owner

1. **Neon:** production DB; `db:migrate`, then `db:seed` only if wanted (`-- --force` for prod). Set `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED`.
2. **Secrets (Vercel env):** `BETTER_AUTH_SECRET` (32+), `GUEST_TOKEN_SECRET` (32+), `CRON_SECRET` (16+), `OWNER_EMAIL`, `EMAIL_FROM`. `ALLOW_DEV_STAFF_LOGIN` must stay unset (forced off in production anyway).
3. **URLs:** `BETTER_AUTH_URL` and `NEXT_PUBLIC_SITE_URL` = the final https domain (no trailing slash). Fix the 3000/3100 inconsistency (QA-13) first.
4. **Google OAuth:** redirect URI `https://<domain>/api/auth/callback/google` (Facebook sign-in was removed 2026-12-01); staff sign in with Google only.
5. **Upstash Redis:** `UPSTASH_REDIS_REST_URL` / `_TOKEN` (required in production). Decide QA-02.
6. **Turnstile:** `TURNSTILE_SECRET_KEY` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, with the production hostname allowed.
7. **Resend:** verified sending domain, `RESEND_API_KEY`.
8. **Vercel Blob:** create a public store, `BLOB_READ_WRITE_TOKEN`.
9. **MapTiler:** `NEXT_PUBLIC_MAPTILER_KEY`, restricted to the production domain (it ships in the browser).
10. **Cron:** `vercel.json` runs `/api/cron/purge-positions` daily at 03:00 UTC; Vercel sends `Authorization: Bearer $CRON_SECRET`. Hobby plan keeps positions 24–48 h.
11. **`serverActions.allowedOrigins`:** not needed on a single Vercel domain; add it only behind another proxy or a second domain. **`NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`** (documented in Next's self-hosting guide) is for self-hosted multi-instance deployments and is not in `.env.example`; not needed on Vercel.
12. After the first deploy, toggle "épuisé" in one browser and watch another (CATALOGUE decision, §9 of ORCHESTRATION); if stale for minutes switch the storefront reads to `use cache: remote`.
13. Run the three-device end-to-end test (section 6) on the deployed preview.
