# TEST PLAN — Monday 2026-11-30, morning

Goal: verify the whole storefront end to end against the real backend, including the parts that could not be tested on 2026-11-29 (placing an order, live tracking, sign-in, emails).

**Structure:** Part A (sections 0 to 9) is the manual checklist to run first thing. Part B (after section 9) is the design for a new committed Playwright e2e suite. **Owner decision (2026-11-29, in chat): re-add automated e2e tests**, which reverses the 2026-11-24 "no automated tests" decision. Because of that, `CLAUDE.md` ("No automated tests… do not add test frameworks or specs") and `ORCHESTRATION.md` §4 "Quality" and §9 must be updated before any agent starts Part B (step B0).

## 0. Before 11:30 (setup, ~20 min)
- [x] `corepack pnpm install`, then `corepack pnpm exec next typegen`. _(2026-11-30: done, lockfile up to date, types generated)_
- [x] `.env.local` present (DB, `BETTER_AUTH_SECRET`, `GUEST_TOKEN_SECRET`, `OWNER_EMAIL`, `ALLOW_DEV_STAFF_LOGIN=true`). The dev DB was migrated and seeded on 2026-11-29; if the data looks wrong run `corepack pnpm db:seed -- --reset-orders` (this rewrites the demo orders). _(2026-11-30: DB, secrets, OWNER_EMAIL, dev staff login present; data looked right, no re-seed)_
- [ ] Optional keys, each unlocks one test: `NEXT_PUBLIC_MAPTILER_KEY` (live map), `RESEND_API_KEY` (emails), `UPSTASH_REDIS_REST_*` (real rate limit), Turnstile keys, Google/Facebook client id and secret. _(2026-11-30: only the DB, auth, GUEST_TOKEN and OWNER keys are filled. EMPTY: MapTiler, Resend, Upstash, Turnstile, Google, Facebook, Blob, CRON_SECRET. The tests that need them cannot run; see section 5 and the final report)_
- [x] `corepack pnpm lint`, `corepack pnpm exec tsc --noEmit`, `corepack pnpm build`: all three must pass first. _(2026-11-30: lint exit 0, tsc exit 0, build exit 0)_
- [x] `corepack pnpm dev -p 3000`. Seed accounts: customer `amine.benali@example.dz` / `dentelle2025`; staff (dev login) `manager@dev.local`, `cuisine@dev.local`, `livreur@dev.local`; owner = `OWNER_EMAIL`. _(2026-11-30: dev server on :3000, manager dev login returns 200)_
- [ ] Opening hours: Sun to Thu 11:30–23:00, Fri 14:00–23:30, Sat 11:30–23:30. **Monday is open from 11:30.** Before then the confirm button is disabled by design; start section 3 only after opening time (or change the hours in `/admin/reglages`).

## 1. Browse (desktop 1440 px, then mobile 390 px)
- [x] Home: hero, ribbon text from the admin, three home sections, delivery estimator by commune. _(2026-11-30: pass at 1440 and 390; the ribbon is not shown on mobile; estimator: Hydra 30–35 min, Dely Ibrahim 45 min, Oran refused)_
- [x] Menu: category filter, label filter, search, sort (popularity, price), URL stays in sync. _(2026-11-30: pass; on mobile, filters and sort are in the "Filtres et tri" sheet, which closes on Escape)_
- [x] Product page: gallery, price, allergens, add to cart, quantity, favourite heart. _(2026-11-30: pass; mobile gallery buttons are named "Photo n")_
- [x] Sold-out product (mark one "épuisé" in `/admin/carte`): shows "Épuisé", add button disabled, cart line flagged with "Retirer". _(2026-11-30: pass on the product page, the menu card and the cart line; reverted to "Disponible" right after)_
- [x] Unknown slug shows the not-found page with a way back. _(2026-11-30: pass; HTTP status is 200, not 404, for an unknown slug in dev, see TODO #18)_
- [x] Console: no errors or hydration warnings on any page (the dev-only "URL data outside Suspense" message is known, see TODO #3). _(2026-11-30: no errors or hydration warnings beyond the known TODO #3 message; mobile /menu logs 3 "preloaded but not used" image warnings, TODO #19)_

## 2. Cart
- [x] Add, change quantity, remove, empty state offers "Voir la carte". _(2026-11-30: pass; the empty-state button says "Découvrir la carte", not "Voir la carte")_
- [x] Free-delivery meter uses the threshold from the admin settings. _(2026-11-30: pass; threshold 3 000 DA matches the seed, "Plus que 400 DA" at 2 600 DA)_
- [x] Tamper test: edit prices in `localStorage` (`ladentelle:v2`); the charged total must not change. _(2026-11-30: pass; the stored cart holds only slug and quantity, and totals are unchanged after tampering and reload)_

## 3. Checkout as guest (open hours only)
- [x] Missing fields give inline French errors and focus the first one. _(2026-11-30: pass, 4 inline French errors, first field focused)_
- [x] Pick a commune: fee and ETA appear, "Total avant livraison" becomes the final total. _(2026-11-30: pass, Hydra: 600 DA, 30–35 min, "Total avant livraison" becomes "Total net à régler" 3 200 DA; the quote takes 3 to 5 s in dev)_
- [x] Promo field absent for guests; helper line with "Créer un compte" visible. _(2026-11-30: pass)_
- [x] Place an order with a guest email; lands on confirmation with the tracking link and the single account card. _(2026-11-30: pass, order LD-78223, confirmation shows the tracking link, the handover code and one account card)_
- [x] Order appears in `/admin/commandes` (log in as `manager@dev.local`). _(2026-11-30: pass, LD-78223 in the manager feed)_
- [x] Rapid double submit: only one order created. _(2026-11-30: pass, a double-click created exactly one order)_
- [x] Pause ordering in the admin: banner appears, confirm disabled, cart still buildable. _(2026-11-30: pass, banner "Les commandes sont momentanément suspendues", confirm disabled, cart and add-to-cart still work; resumed and verified)_

## 4. Checkout as customer
- [x] Sign in with the demo customer; profile and addresses prefill. _(2026-11-30: pass, `?next=/commande` returns to checkout; name, phone, saved address prefilled)_
- [x] Promo field visible; personal welcome code offered as a chip; discount shown from the server. _(2026-11-30: pass, chip BIENVENUE-AMINE, − 500 DA and total 3 900 DA from the server; the answer takes 3 to 5 s in dev, TODO #23)_
- [ ] Same code reused: rejected with a message under the field (no toast). _(2026-11-30: FAIL, the field collapses with no message and no toast; the total stays correct. TODO #25, related to the nested form in TODO #22)_
- [x] Save address, change preference, place the order. _(2026-11-30: pass, orders LD-76554 and LD-61636; new address saved then deleted, "Monnaie sur 5 000 DA" kept on the order)_

## 5. Order lifecycle and live tracking (three browser profiles)
- [x] Manager: accept with an ETA, assign courier (Mehdi K.). Kitchen: preparation, then prête. _(2026-11-30: pass on LD-76554 and LD-78223: accept 30 and 45 min, assign Mehdi K., kitchen without assign/cancel controls)_
- [x] Courier (`livreur@dev.local`, phone width, `/admin/livraisons`): pick up the order, share location (Chrome DevTools > Sensors can fake GPS). _(2026-11-30: pass with Chromium geolocation emulation: pick-up, then `POST /api/courier/position` 204 on every post; a real phone was not tested)_
- [ ] Customer `/suivi`: timeline moves, ETA, courier first name, handover code; marker moves within about 17 s of a new position (10 s post + 7 s poll). _(2026-11-30: PARTIAL. Pass: every transition appears on `/suivi` within 2 to 10 s, ETA, courier first name "Mehdi", handover code, API position moves. NOT TESTED: the marker itself, because `NEXT_PUBLIC_MAPTILER_KEY` is empty)_
- [x] Guest link: timeline and ETA only, blurred map teaser, no courier or position in the page. _(2026-11-30: pass on LD-78223: teaser "Créez un compte pour suivre votre livreur", `mapLocked: true`, `courier: null`, `position: null`, no "Mehdi" in the DOM; guests do see the handover code, by owner decision)_
- [x] Wrong handover code is rejected and rate-limited; the right one delivers and polling stops. _(2026-11-30: pass, 5 wrong codes then "Trop de tentatives. Réessayez dans 15 minutes", the right code is refused too until the window ends, then it delivers; polling makes 0 requests on a delivered order)_
- [ ] Refuse and cancel an order: reason shown on `/suivi`, promo gives back. _(2026-11-30: PARTIAL. Pass: refusal "Trop de commandes" (LD-82799) and cancel "Client injoignable" (LD-70473) shown on `/suivi`. NOT TESTED: promo given back, no unused code was available; covered only by the ORDERS harness)_
- [x] No MapTiler key or no WebGL: static map fallback with the French notice. _(2026-11-30: pass, "Carte en direct indisponible sur cet appareil." with the timeline; the notice does not say the key is missing)_
- [x] Signing up from the guest teaser and `claimGuestOrder`: order attaches, map unlocks, old guest link stops working. _(2026-11-30: pass on LD-78223: signup from the teaser returned to `/suivi`, the order attached, courier and position unlocked, the old link answers 404)_

## 6. Account and auth
- [ ] Sign up (Turnstile test key), welcome toast with code, password rules, consent link. _(2026-11-30: PARTIAL, pass with the dev Turnstile key: weak password and missing consent refused inline, consent link to the privacy page, account created and welcome code issued (email logged, toast not observed); real Turnstile not tested)_
- [x] Sign in and out, `?next=` returns to the origin page, signed-in users are redirected away from `/connexion`. _(2026-11-30: pass, `?next=` for /commande and /favoris, signed-in users leave `/connexion`; sign-out not clicked, only the session end after account deletion was checked)_
- [x] Password reset: neutral message for unknown emails, link works once, old password dead. _(2026-11-30: pass, identical neutral message for known and unknown emails, the link works once (replay returns 400 INVALID_TOKEN), the old password is dead, weak new password refused, limit 3 requests per hour answers 429)_
- [ ] Google and Facebook sign-in (needs credentials); a Google account not on the staff allowlist is refused at `/admin/connexion`. _(2026-11-30: NOT TESTED, no Google/Facebook credentials; the buttons are dead ends without them, TODO #26)_
- [x] Profile, addresses (add, default, delete), favourites (guest favourites merge on sign-in), order history. _(2026-11-30: pass, profile edit persists, addresses add/default/delete verified through the export, guest favourite merged on sign-in)_
- [x] Privacy: export downloads JSON; delete a throwaway account with the typed confirmation. _(2026-11-30: pass, export JSON has the user data and no secrets or other users data; deletion needs the typed word, kills the session, the order keeps its total and is anonymised)_

## 7. Security spot checks
- [x] Signed-out calls to `/compte*` redirect to `/connexion?next=`; `/admin*` redirect to `/admin/connexion`. _(2026-11-30: pass on curl for `/compte`, `/compte/commandes`, `/admin`, `/admin/commandes`, `/admin/carte`; the APIs answer 401. `/favoris` stays public by design: guest favourites)_
- [x] A customer cannot open `/admin`; kitchen and courier see only their screens. _(2026-11-30: pass; customer goes to `/admin/connexion?error=STAFF_NOT_ALLOWED`; kitchen gets Commandes + Disponibilité and "Accès refusé" elsewhere; courier gets only Livraisons; manager is refused team and journal)_
- [x] Another customer's order id returns not-found on `/suivi` and the tracking endpoint. _(2026-11-30: pass; the guest order LD-90101 is 404 for Amine, and `/suivi` shows "Commande introuvable" with no personal data; his own order returns 200)_
- [x] Production build only: `/api/auth/dev-staff/sign-in` returns 404 and no secret appears in `.next/static`. _(2026-11-30: pass on `next start`: dev staff sign-in 404, 0 hits for DATABASE_URL, both DB URLs, BETTER_AUTH_SECRET and GUEST_TOKEN_SECRET in `.next/static`, security headers present)_

## 8. Layout and accessibility (scripted, `scripts/shot.mjs`)
- [x] Every route at 320, 360, 390, 768, 1024, 1280, 1440 px: no horizontal overflow, no clipped content. _(2026-11-30: 12 routes × 7 widths = 84 pages (signed in where needed): no horizontal overflow and no broken image anywhere; one clipped button at 320 px, TODO #29; `/commande/confirmation` and a real `/suivi` order were not in the sweep)_
- [ ] Keyboard only: focus visible, sheets trap focus and close on Escape. _(2026-11-30: PARTIAL, Escape closes the mobile filters sheet; focus rings and focus traps were not tested)_
- [ ] Reduced motion: view-transition slide dropped, map marker jumps instead of gliding. _(2026-11-30: NOT TESTED visually; the code has `prefers-reduced-motion` rules in `globals.css`, `NavDirection` and `LiveMap`)_
- [ ] Every control has an accessible name; tap targets at least 32 px (44 px for primary mobile actions). _(2026-11-30: names pass, 0 unnamed controls on 84 pages; tap targets FAIL on phones, TODO #28)_

## 9. Wrap-up
- [x] Record results in `TODO.md` (statuses) and the STOREFRONT_UI row of `ORCHESTRATION.md` (still says "not started"). _(2026-12-01: done; findings list = `docs/qa/E2E_REPORT.md`, triaged into TODO #35 to #45, plus #18 to #34 from the manual run)_
- [ ] Decide CR-8 and the privacy page text. _(CR-7 decided 2026-11-30: availability, no change. CR-8 and the privacy text are still open: they touch stored customer data)_
- [x] Re-seed with `db:seed -- --reset-orders` if the demo orders were changed. _(2026-11-30: done, the 5 board orders are back; test orders and Amine's consumed welcome code remain, TODO #34)_ _(2026-12-01: every e2e run also re-runs `db:seed`; no order reset since)_
- [x] Commit when you say so. _(2026-12-01: you said to commit once done)_

## Cannot be verified without you
Real phone GPS with the screen off, Safari/iOS, real Resend delivery, Facebook and Google OAuth round-trips, real Cloudflare Turnstile, and a Vercel deployment (cache freshness across instances).

---

# PART B — New e2e suite for the storefront (orchestrated like the backend build)

> **Status 2026-12-01:** DONE on the dev server (`E2E_DEV=1`) against the dev database by owner decision. All four waves ran; results and findings: `docs/qa/E2E_REPORT.md`, triage in `TODO.md` #35 to #45. The production build cannot run without Upstash (TODO #44).

Principle: **tests assert what must hold; audits report what is wrong or missing.** A failing test blocks; an audit spec never fails the run, it writes findings to `docs/qa/E2E_REPORT.md` with severity, page, steps, screenshot and suggested fix. "No Algerian features", "can't be real" and "dead ends" are audits, because those are product gaps, not regressions.

## B0. Prerequisites (owner, ~15 min, before launching anything)
- [ ] Approve in writing the reversal of the 2026-11-24 decision. Update `CLAUDE.md` (Commands, the "No automated tests" lines, Definition of done) and `ORCHESTRATION.md` §4 and §9.
- [ ] **A separate Neon branch for tests** (never the dev DB that holds the demo data). Put its URLs in `.env.test.local` (git-ignored; add the pattern to `.gitignore`).
- [ ] Approve the new dev dependency `@axe-core/playwright` (accessibility). `@playwright/test` is already installed.
- [ ] Opening-hours problem: orders can only be placed in opening hours. Decision: a test-only seed with 00:00–24:00 hours on the test branch, plus one dedicated test that sets real hours to verify the closed state.

## B1. Streams (agents), in this order
Same rules as `ORCHESTRATION.md`: one owner per path, status board, change requests, small Conventional Commits, no `git add -A`.

| Wave | Stream | Owns | Depends on |
|---|---|---|---|
| 1 | **E2E_FOUNDATION** | `playwright.config.ts`, `e2e/support/**` (fixtures, DB reset, login helpers per role, console/network collectors, Algerian test data), `package.json` scripts (`e2e`, `e2e:audit`, `e2e:ui`), `.env.test.example`, `docs/qa/E2E.md` | B0 |
| 2 (parallel) | **E2E_FLOWS** (UI + UX) | `e2e/flows/**` | wave 1 |
| 2 | **E2E_WIRING** (backend + wiring) | `e2e/wiring/**` | wave 1 |
| 2 | **E2E_AUDIT** (dead ends, reality, Algeria) | `e2e/audit/**` | wave 1 |
| 3 | **E2E_REPORT** | `docs/qa/E2E_REPORT.md`, triage into `TODO.md` | wave 2 |

Test code never edits product code. A bug found is reported with a repro and fixed in a separate task.

## B2. E2E_FOUNDATION: infrastructure
- [ ] Config: projects `desktop` (1440), `tablet` (768), `mobile` (Pixel 7, 390) and `mobile-small` (320); read-only specs run in parallel, order-lifecycle specs run serially (shared DB state); traces and screenshots on failure; HTML reporter; `webServer` starts `next start` on a production build (catches what dev hides), with an `E2E_DEV=1` switch for `next dev`.
- [ ] Global setup: `db:migrate` on the test branch, seed (test hours), `--reset-orders` between lifecycle specs.
- [ ] Fixtures: `asGuest`, `asCustomer(email)`, `asStaff(role)` (dev staff login), `freshCustomer()` (unique throwaway account), `cartWith(slugs)`, `placeOrder()` through the real UI, `courier.postPosition()` (real `POST /api/courier/position`).
- [ ] Collectors on every test: console errors and warnings, hydration warnings, failed requests, 4xx/5xx, uncaught exceptions. **Default: any console error fails the test** unless it is in an allowlist file with a reason (first entry: the known dev-only "URL data outside Suspense" message, `TODO.md` #3).
- [ ] Turnstile: always-pass test keys (`1x00000000000000000000AA`); a second run with the always-fail key for `CAPTCHA_FAILED` paths.
- [ ] Email: Resend unset, so the app logs links; a helper reads them from the server log. With a Resend test key, assert on the real outbox.

## B3. E2E_FLOWS: UI and UX (assertions)
**UI (`e2e/flows/ui-*.spec.ts`)**
- [ ] Every storefront route at 320/360/390/768/1024/1280/1440: no horizontal overflow, no clipped text, nothing outside the viewport, images loaded (`naturalWidth > 0`), layout shift after hydration under 0.1.
- [ ] Visual snapshots of key screens (home, menu, product, cart, checkout, tracking, account) at desktop and mobile, with dates and live data masked.
- [ ] Design rules: no hex or arbitrary colours in computed styles outside the allowed list, one font family, tap targets at least 32 px (44 px for primary mobile actions).
- [ ] Accessibility with axe on every route and state (empty, error, sheet open, toast): zero serious or critical violations; every control has an accessible name; visible focus; sheets trap focus and close on Escape; reduced motion drops the slide and the map glide.
- [ ] Every state renders: loading skeleton, empty cart, empty favourites, empty history, error, 404, closed, paused, sold out, offline polling ("Reconnexion…").

**UX (`e2e/flows/ux-*.spec.ts`)**
- [ ] Click budget: from `/` to a placed guest order. The test records the count and fails above a budget (start: product from home in 2 clicks, add in 1, checkout in 2, submit in 1).
- [ ] Every action gives feedback: add to cart (toast + badge), favourite, quantity change, address save, promo apply or reject, form errors (inline, focus on the first), submit (loading state, no double submit).
- [ ] No redundant messaging: at most one banner and one toast at a time; a toast never repeats for the same action.
- [ ] Navigation: back button, `?next=` round trip after sign-in, deep links (product, tracking), cart survives reload, sign-in and a second tab, no dead-end page (every page offers a way forward).
- [ ] Forms: keyboard-only completion, `autocomplete` attributes, mobile keyboards (`inputmode`, `type=tel` / `email`), paste-friendly phone fields.
- [ ] Copy: French only, sentence case, no leftover English or placeholder text ("lorem", "TODO", "undefined", "null", "NaN", "[object Object]"), no raw error codes shown.

## B4. E2E_WIRING: backend issues and frontend-backend wiring (assertions)
- [ ] **Contract map:** a spec listing every Server Action and Route Handler the storefront calls (`quoteCart`, `placeOrder`, `claimGuestOrder`, account actions, tracking, export) and asserting each is exercised by at least one UI path (no unreachable action, no UI control calling nothing).
- [ ] **Money invariants:** server total equals the UI total after a quote. Tampered `localStorage` prices, quantities above the maximum, negative or fractional quantities, another zone id and a replayed quote never change the charged total or place an order. A promo discount applies once. Free-delivery threshold boundary (threshold minus 1 DA, exactly the threshold). Percent discount floors. Refused and cancelled orders return the promo.
- [ ] **Validation parity:** each form's client rules match the server zod rules (same accepted and rejected phones, emails, passwords); every `fieldErrors` path maps to a visible field (no error shown nowhere).
- [ ] **Error-code mapping:** force each `ErrorCode` (`VALIDATION`, `CLOSED`, `UNAVAILABLE`, `PROMO_INVALID`, `RATE_LIMITED`, `CAPTCHA_FAILED`, `CONFLICT`, `NOT_FOUND`, `UNAUTHENTICATED`, `INTERNAL`) and assert the French message and where it appears. Include a thrown server error: no stack trace, no blank page.
- [ ] **Auth matrix:** signed-out, customer and each staff role against every storefront entry point and `/api/*`. IDOR on order ids, tracking ids, addresses and favourites. Guest token wrong, missing or expired. After `claimGuestOrder` the old link is dead. A deleted account's orders are anonymised and its session is dead.
- [ ] **Lifecycle across actors** (guest, manager, kitchen, courier): `en_attente` to `livree`, plus refuse and cancel. The customer page shows each transition within one poll. Handover code wrong, right and rate-limited. A guest never receives courier name, position or map data (assert on the raw JSON and the DOM).
- [ ] **Live tracking:** the courier posts N positions and the marker moves. Positions are rejected outside Algiers, with bad accuracy or a wrong clock. Polling pauses in a hidden tab, backs off on failure and stops on a terminal status.
- [ ] **Cache and freshness:** an admin edit (price, sold out, hours, pause, hero text, zone fee) shows on the storefront within the documented time, and immediately after `updateTag`. A product created after the build is reachable. Archived and hidden products return 404.
- [ ] **Concurrency:** double submit of the same order, two staff accepting the same order, add-to-cart during a quote refresh.
- [ ] **Rate limits and captcha:** sign-in, sign-up, reset, placeOrder, handover and export. With the failing Turnstile key every guarded action is refused.
- [ ] **Headers and secrets:** security headers present, no secret in `.next/static`, dev staff login returns 404 in production mode, cookies `HttpOnly`, `Secure`, `SameSite`.
- [ ] **Data hygiene:** deleting an account through the UI removes what it should and keeps order totals; the export JSON contains the user's data and no secrets or other users' data.

## B5. E2E_AUDIT: dead ends, things that can't be real, Algerian fit (findings, not pass/fail)
**Dead ends (no backend logic behind the UI)**
- [ ] A crawler visits every storefront route and clicks every link, button, tab, chip and icon at desktop and mobile. For each it records one of: navigation, network call, DOM change, toast, or **nothing happened** (a finding). It covers disabled controls (flag any with no stated reason), `href="#"`, empty handlers, links to missing pages, and buttons that only show a toast.
- [ ] A list of every UI element with no server counterpart (static text standing in for a feature).

**Features that can't be real (claims the system can't back)**
Suspected from a code scan; verify each against the backend or mark it as a claim for the owner to confirm:
- [ ] "Caisson isotherme 65°C" (product page), "Emballage isotherme thermorégulé" (cart), "Viandes 100% halal / Traçabilité intégrale", "Reçu officiel délivré sur place", "Livraison rapide · 35–50 min" (is the range the zone ETA or a constant?), "Salons privés & réceptions" and the maître d' phone, "Accord du chef", preparation times and "1 personne" servings, popularity numbers.
- [ ] Promised versus delivered: ETA versus real delivery time (use the seeded orders' timestamps); "suivi en direct" with an idle courier; receipts; emails promised on screen but only sent when an email exists.
- [ ] Every number and badge on screen is traced to a database field or flagged as hardcoded.

**Algerian optimisation (what exists, what is missing)**
Present today: French UI, dinars with NBSP grouping, cash on delivery with a change preference, Algiers time (UTC+1), Algerian mobile validation, per-commune zones and fees.
- [ ] Test what exists: every Algerian mobile format is accepted and normalised (05, 06, 07 prefixes, with and without the leading 0, `+213`, `00213`, spaces and dashes); a landline is refused as the order contact; no `Intl` or locale price formatting anywhere; dates and times show Algiers time whatever the browser time zone (run with a different `timezoneId`); prices and phone numbers never wrap.
- [ ] Report the gaps (for the owner to decide, not necessarily to build):
  - no Arabic or Darija and no RTL (`<html lang="fr">`);
  - no online payment (CIB, Edahabia, BaridiMob) by decision, and no card on delivery either;
  - no Ramadan mode (iftar hours, special opening times) beyond generic closures;
  - delivery limited to the five seeded zones, with no other communes or wilayas and no "notify me" path;
  - no landmark ("point de repère") field, no map pin and no "use my location" at checkout, although addresses in Algiers are often informal;
  - no WhatsApp ordering or sharing;
  - nothing for unreliable mobile data (retry, offline cart, low-bandwidth images);
  - hours are not holiday-aware.

## B6. Running and reporting
- [ ] Commands (added by E2E_FOUNDATION): `corepack pnpm e2e` (assertions, blocking), `corepack pnpm e2e:audit` (findings), `corepack pnpm e2e:ui` (headed debugging).
- [ ] Definition of done: assertions green on a production build in all four projects; audits produce a report; flaky tests are quarantined with a reason, never retried silently; `docs/qa/E2E.md` explains how to run it on a fresh machine.
- [ ] E2E_REPORT triages every finding into `TODO.md` with a priority, and lists what the suite cannot cover (real phone GPS, Safari/iOS, real OAuth, real emails, Vercel cache behaviour).
- [ ] Add one row per E2E stream to the status board in `ORCHESTRATION.md`.

## B7. Suggested order tomorrow
1. Part A sections 0 to 2 (about 30 min), then sections 3 to 5 after 11:30.
2. B0 prerequisites (you), then launch E2E_FOUNDATION, then the three wave-2 streams in parallel, then E2E_REPORT.
3. Part A section 9 wrap-up, using the E2E report as the findings list.
