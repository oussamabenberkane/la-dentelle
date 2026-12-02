# E2E report: storefront suite (runs of 2026-11-30 to 2026-12-02)

Design: `TEST_PLAN.md` Part B. How to run: `docs/qa/E2E.md`. Every finding is triaged in `TODO.md` (rows #18 to #50).

## How it was run
- **Server:** `next dev` (`E2E_DEV=1`) on port 3200 with the test env, **against the dev Neon database** (owner decision 2026-11-30, `E2E_ALLOW_DEV_DATABASE=yes`). A production build cannot be tested here: it refuses to start without Upstash (`UPSTASH_REDIS_REST_URL/TOKEN` are empty), so sign-in and guest orders answer 500. A separate check on `next start` (port 3300) confirmed that `/menu`, `/` and `/panier` load once, without reload loops.
- **Test hours:** open 24 h, set by `global-setup.ts`. Closed, paused and sold-out states are tested through the test-only route `/api/test/revalidate` (off in production).
- **Projects:** desktop 1440, tablet 768, mobile (Pixel 7), mobile-small 320. Wiring specs (backend) run on desktop only because Better Auth limits sign-in to 10 per minute per IP. Specs that change shared database state run one at a time.

## Results (last complete runs, then re-runs of every failure)
| Run | Passed | Failed | Skipped |
|---|---|---|---|
| Parallel part: flows (all 4 projects) + wiring auth, money, security, validation, guest-link expiry, contract map | 408 | 6 | 85 |
| One-at-a-time part: closed/paused/sold-out states, back-office CRUD, promo showcase, lifecycle, B4 gaps | 83 | 1 | 17 |
| Re-run of those 7 after fixing the stale markers and a corrupted dev cache | all pass | 0 | n/a |
| Audit (`e2e:audit`, desktop + phone) | 14 specs ran | findings, not failures | 0 |

The 7 failures were: four "expected to fail, but passed" markers for the add-button label (fixed meanwhile), a hydration warning on `/menu` and a loop of page reloads caused by a stale dev cache (a production build had written into the same `.next` folder; gone after clearing it), one sign-in 429 under parallel load and one timeout of the uploads test. They pass alone. `corepack pnpm lint`, `corepack pnpm exec tsc --noEmit` and `corepack pnpm build` pass (the build failed once on a Neon connection timeout and passed on retry).

Known product bugs are written as `test.fail("TODO …")`, so the suite is green apart from flakes under load. One expected failure remains: the dev-only staff sign-in ignores the Origin check (TODO #43). Tap targets under 32 px (#28) and the 320 px sticky add bar (#29) are also still marked.

## What the suite checks
- **Layout and accessibility:** overflow at 7 widths on 9 routes, images, layout shift (product page now 0), axe zero serious or critical on every route and state, target size, accessible names.
- **Sheets, keyboard, motion:** focus trap, Escape, focus return, no keyboard pop on phones, visible focus, reduced motion.
- **States:** closed, paused, sold out (menu card and cart), empty cart, loading skeleton, offline "Reconnexion…", expired guest link, 404.
- **Visual snapshots:** home, menu, product, cart, checkout, tracking, account at desktop and phone (14 baselines).
- **UX:** click budget to a guest order, feedback on actions, no duplicate banner or toast, back and `?next=`, form attributes, French copy with no placeholder, double submit.
- **Money, validation, auth, lifecycle, security:** as in the previous report, plus the `00213` phone prefix, percent-promo rounding, uploads authorisation (needs a Blob token for the role checks), archived and hidden 404s.
- **Back office:** products (create, edit, sold out, hide, archive, restore, created after build), zones, settings (hours, pause, threshold), home content, role refusals, audit log.
- **Promo showcase:** create-only versus create-and-showcase, banner for guests and customers, checkout chip with the server discount, per-row switch, re-run dialog and its French errors, personal codes, expired and exhausted codes, wrong roles.
- **Guest link expiry:** works at 4h50 after the order ends, expired at 5h10 (API 404 with `expired:true`, page message), unaffected for in-progress orders, owner and staff.

## Bugs fixed since the first report
Nested promo form (#22/#35), rejected promo feedback (#25), `00213` prefix (#37), prices and phones wrapping at 320 px (#38), logo label, caption contrast, Turnstile role, skeleton roles (#39), product-page layout shift (#40), hardcoded claims (#30, #41, plus "35 min chrono" and "100% Viandes Locales & Épices Nobles"), Facebook sign-in removed (#26), add-button label, hero dot size, archived dish restore, unknown slug answers 404 in dev (#18).

## Audit findings (`e2e/.output/audit/*.json`, 137 findings: 0 high, 21 medium, 46 low, 70 info)
The 5 high findings of the first run (wrapping prices and phone, the halal banner) are gone. What remains medium:
- **Algerian fit gaps:** no Arabic or RTL; five communes only with no "notify me"; no landmark field, no "use my location", no map pin; no Ramadan or holiday hours; online payment absent by decision; WhatsApp only as a contact link.
- **Claims backed by data only:** the "100% Halal Certifié" label is a per-product database field with no certificate behind it; "Reçu officiel" is gone but orders still have no receipt document.
- **Crawler noise to check by hand:** the sold-out tea button reads as a disabled control (it is a real state), "Diminuer la quantité" at quantity 1 is disabled by design, and the hero carousel controls show no visible change in the crawler.

## Cannot cover (needs keys, devices or decisions)
- Production build (needs Upstash), real Upstash behaviour, Turnstile, Resend e-mails, Google OAuth, map marker movement (no MapTiler key), real phone GPS, Safari/iOS, Vercel cache behaviour across instances.
- Not covered: staff invite and role changes, category and label CRUD, the restaurant-info form and closures, content sections and the ribbon, uploads role checks without a Blob token, tablet and phone runs of the wiring specs.
- Unknown product slug is HTTP 404 only in dev; production still streams 200 (TODO #49).
