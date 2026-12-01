# E2E report: storefront suite, run of 2026-11-30 / 2026-12-01

Written by E2E_REPORT. Design: `TEST_PLAN.md` Part B. How to run: `docs/qa/E2E.md`. Triage of every finding is in `TODO.md` (rows #35 onwards).

## How it was run
- **Server:** `next dev` (`E2E_DEV=1`) on port 3200 with the test env, **against the dev Neon database** (owner decision 2026-11-30, `E2E_ALLOW_DEV_DATABASE=yes`). A production build could not be tested: it refuses to start without Upstash (`UPSTASH_REDIS_REST_URL/TOKEN` are empty in `.env.local`), so sign-in and guest orders answer 500. See "Cannot cover".
- **Test hours:** open 24 h (`00:00`→`00:00`), set by `global-setup.ts` on every run. The closed, paused and sold-out states are `test.fixme` (CR-F1: settings and catalogue are cached for up to 1 h, so a raw SQL change never shows).
- **Projects:** desktop 1440, tablet 768, mobile (Pixel 7), mobile-small 320. Wiring specs (backend, no viewport dependence) run on desktop only: the Better Auth sign-in limit (10 per minute per IP) makes four parallel projects fail.

## Results
| Run | Passed | Failed | Skipped / not run |
|---|---|---|---|
| Foundation self-checks | 12 / 12 | 0 | 0 |
| Full suite (wiring on all 4 projects), dev server | 510 | 9 | 80 skipped, 117 not run (serial chains behind a failure) |
| Full suite (wiring on desktop only), dev server | 319 | 2 | 77 skipped |
| The 2 remaining failures, re-run alone after fixes | 34 | 0 | 0 |
| Audit (`e2e:audit`, desktop + phone) | 7 / 7 specs ran | n/a (findings, not failures) | 0 |

The 2 failures of the last full run were a product-page layout-shift test that is intermittent (now quarantined with a reason) and a network reset on the Cloudflare Turnstile script (allowlisted as an external flake). Both pass alone. `corepack pnpm lint` and `corepack pnpm exec tsc --noEmit` pass; `corepack pnpm build` passed on its second attempt (the first hit a Neon connection timeout).

The specs mark known product bugs with `test.fail("TODO …")`, so the suite is green apart from flakes. The list below is therefore the list of bugs the suite proves.

## What the suite checks (green)
- **Layout:** no horizontal overflow, nothing off-screen, images loaded, at 7 widths on 9 routes. Prices and phones do not wrap on the tablet and desktop widths.
- **Accessibility (axe):** zero serious or critical on every route and state except the tracked rules below.
- **Sheets and keyboard:** focus trap, Escape, focus return, no keyboard pop on phones; visible focus; reduced motion drops the sheet movement (phones).
- **UX:** click budget to a guest order, feedback on every action, no duplicate toast or banner, back button, `?next=` round trip, form attributes (`inputmode`, `autocomplete`), French copy with no placeholder or raw values, double submit places one order.
- **Money:** a tampered cart, quantity, zone or replayed quote never changes the charged total; free-delivery boundary; promo applies once.
- **Auth and data:** role matrix on pages and `/api/*`, other customers' orders return 404, guest token wrong or missing, claim kills the old link, export contains only the user's data, deletion anonymises orders and kills the session.
- **Lifecycle across actors** (guest, manager, kitchen, courier, owner): accept, assign, prepare, pick up, deliver, refuse, cancel; handover code wrong, right and locked after 5 wrong codes; the guest never receives courier, position or map data (raw JSON and DOM).
- **Security:** headers, cookie flags, no secret in the client bundle, hostile URLs never give a stack trace or a blank page.
- **Contract map:** every Server Action and Route Handler is classified and reachable from a UI path.

## Bugs proved by the suite (expected-fail tests)
| Where | Bug | Rule / test |
|---|---|---|
| Header, every route (desktop, tablet) | Logo link `aria-label` "La Dentelle — Accueil" does not contain its visible text | axe `label-content-name-mismatch` (serious) |
| `/`, `/menu` | 10 px uppercase captions fail contrast | axe `color-contrast` |
| `/commande` | Turnstile wrapper `div[aria-label="Vérification anti-robot"]` has a prohibited ARIA attribute | axe `aria-prohibited-attr` |
| `/menu/rechta-imperiale` | Layout shift 0.208 (limit 0.1) on some loads | quarantined, intermittent |
| `/menu/<slug>` | Unknown slug answers HTTP 200 | #18 |
| `/commande` | Reused promo gives no message | #25 |
| Phones | Many tap targets under 32 px | #28 |
| `/menu/<slug>` at 320 px | Sticky add-to-cart bar overflows | #29 |
| Checkout and sign-up | `00213…` phone prefix refused by form and server (`normalizePhone`) | new |
| `/commande` (signed in, items in the cart) | Nested `<form>`: hydration error (the audit crawler still reproduces #22; the flows test used an empty cart) | #22 |
| `/favoris` (signed in) | Hydration mismatch of server-rendered attributes | new |
| Dev only | `POST /api/auth/dev-staff/sign-in` does not check Origin (404 in production) | new, low |

## Audit findings (`e2e/.output/audit/*.json`, 81 findings: 5 high, 21 medium, 26 low, 29 info)
**High**
- Prices "1 000 DA", "2 000 DA", "5 000 DA" wrap over 3 lines on `/commande` at 320 px, and they use a plain space instead of a no-break space (`lib/format.ts` is the only formatter, so check which component builds these).
- The phone "+213 550 48 92 11" wraps over 2 lines on `/compte` at 320 px.
- "Viandes 100% halal / Traçabilité intégrale" is a hardcoded banner on every product page, desserts and drinks included.

**Medium**
- Hardcoded claims: "Caisson isotherme 65°C" (product pages), "Emballage isotherme thermorégulé" (cart), "Reçu officiel délivré sur place" (no receipt document or number exists), the e-mail promise (only sent when an address exists). The per-product "100% Halal Certifié" label is a database field, but there is no certificate field behind it.
- Hero carousel: "Slide précédent" and the slide dots show no visible change on click (may be crawler detection).
- Algerian fit gaps: no Arabic or Darija and no RTL; five communes only with no "notify me" path; no landmark ("point de repère") field, no "use my location", no map pin; no Ramadan or holiday hours; WhatsApp only as a contact link; no offline cart or retry; online payment absent by decision.

**Low and info:** console warnings during crawls, "Aller au contenu" skip link covered by another element, one unnamed input in an overlay on `/compte`, dev-only image-preload warnings (#19). Dates and times do not change under another browser time zone, and there is no `Intl` or `toLocale*` use outside `lib/format.ts`.

## Test problems found and fixed on the way (not product bugs)
- `.env.test.example` placeholder secrets were too short (guest token under 32 characters, cron secret under 16): guest `placeOrder` answered INTERNAL and the cron route 503. Fixed (CR-W3).
- ESLint was reading Playwright's generated report folders: ignored in `eslint.config.mjs`.
- Dev-only React warnings ("server caches disabled", "negative time stamp") and an external Cloudflare network reset are in the console allowlist with reasons.
- Playwright wipes `e2e/.output` on every run (the audit JSON is copied to `C:\tmp\audit-last` after the final audit run).

## Cannot cover (owner decisions or missing keys)
- **Production build:** needs a real Upstash database (the dev env has none). Without it the production server answers 500 on sign-in and guest orders, which is the intended fail-closed rule; the suite ran on `next dev` instead. `ALLOW_DEV_STAFF_LOGIN` is forced off in production, so staff specs (lifecycle) also need `next dev` (TODO #32).
- Map marker movement (no MapTiler key), real phone GPS, Google/Facebook OAuth, real Turnstile, Resend e-mails, Upstash behaviour, Safari/iOS, Vercel cache behaviour across instances.
- Closed, paused and sold-out states (CR-F1), visual snapshots, loading skeletons, the offline "Reconnexion…" state.
- Back-office CRUD, archived and hidden product 404s, percent-promo rounding: not covered.
