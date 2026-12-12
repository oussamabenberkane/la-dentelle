# Storefront: design decisions (STOREFRONT_UI, wave 4)

Agent: STOREFRONT_UI. Skills applied: `ui-ux-pro-max:ui-ux-pro-max` (UX priority rules: accessibility, touch, forms and feedback, motion) and `frontend-design:frontend-design` (plan, review against the brief, build). Where a skill conflicts with the design system, **`stitch_ladentelle/modern_maghreb_fine_dining/DESIGN.md` and the `@theme` tokens in `app/globals.css` win**.

## 1. Brief and plan

- **Subject:** the customer storefront of La Dentelle, a fine-dining restaurant in Hydra, Algiers. French UI, dinars, cash on delivery.
- **Job of this wave:** swap the localStorage mock for the real backend **without changing how the storefront looks or moves**. No redesign. New surfaces are designed to feel native to the existing system.
- **Tone:** "Modern Maghreb fine dining": luminous, hospitable, architectural. Customers are at ease; the owner does not want them pestered.
- **The one memorable element (unchanged):** the circular "dentelle" forms and the emerald/ochre palette. The new memorable moment is the **live courier marker gliding on a real map**, which is a reward of having an account (see §6).
- **Palette roles (unchanged, tokens only):** emerald `primary` / `primary-container` for actions and the closed-state banner's calm surface, ochre `secondary(-container/-fixed)` sparingly for status and the account perks, terracotta `tertiary` only for urgency (sold-out chip, reconnecting notice), `surface-*` ladder for every surface. No hex in components. (The static-map fallback keeps two route strokes as SVG attributes because SVG cannot read Tailwind tokens; MapLibre paint properties take colour strings, so the live map uses the same two values declared once in `components/tracking/map-colors.ts`.)
- **Type roles (unchanged):** Plus Jakarta Sans via the token scale. Headline tight and bold; body `body-md` with generous line height; lines under ~75 characters (`max-w-*` on prose). Uppercase tracked labels stay reserved for dietary/heritage tags and currency; new copy does **not** add eyebrows.
- **Layout concept:** unchanged desktop/mobile trees (swapped at `md:`). New blocks slot into existing grids:

```
Header ─────────────────────────────────────────────
Ordering banner (only when closed/paused, slim, under the header, no layout jump: reserves 0px when open)
Page …
  Checkout  [coordonnées][adresse][promo (members)][règlement]   | sticky summary (server quote)
  Suivi     [map (members) | blurred teaser (guests)] [timeline] | courier + handover + recap
```

## 2. Invariants preserved (do not regress)

1. Look and motion: tokens, radii (`rounded-2xl/3xl`, pill shapes on mobile), `shadow-card/soft/float`, `ViewTransition` page push (direction from `NavDirection`), `backWithTransition`, `animate-swap-in`, `MotionConfig reducedMotion="user"`. All motion is compositor-only (transform/opacity); the courier marker uses MapLibre's marker transform, the free-delivery bar uses `x` not `width`.
2. Desktop and mobile remain **separate trees** swapped at `md:`; per-route mobile chrome stays in `components/layout/nav.ts#mobileRoute`.
3. Layout pitfalls from CLAUDE.md: grids have explicit `grid-cols-1`; never `hidden` together with `inline-flex`-type classes on the same element; prices are `whitespace-nowrap`; sticky bars reserve `pb-40`/`pb-safe`.
4. `data-testid`s used by the old dev scripts are kept where cheap, but no automated test relies on them any more.
5. No `Date.now()`, `Math.random()`, `new Date()` during prerender of client components: `useNow` (external store, server snapshot 0) in `components/orders/OrderParts.tsx`; server components that need "now" call `connection()` first, behind `<Suspense>`.
6. `<Activity>` keeps visited routes mounted: transient state (open sheets, pending overlays, password fields) is reset with `useOnHide`.
7. Money is formatted only by `lib/format.ts`. Times are Algiers time.

## 3. Data flow (new)

- **Server pages fetch, client views render.** `getCatalogue / getProductBySlug / getHomeContent / getStorefrontSettings / getZones` are cached (`'use cache'`), so pages/layouts may await them and stay in the static shell. Request-time reads (`getViewer`, `getOrderingStatus`, account/order reads) sit behind `<Suspense>`.
- **`StorefrontProvider`** (shop layout) gives client components a **lean** product list (slug, name, price, first image, availability… enough for cart lines, header, favourites) plus restaurant info and the free-delivery threshold. Full `ProductDTO`s travel as props only to the pages that render cards.
- **Session in the UI.** `SessionData` (server, in `<Suspense>`) reads `getViewer()` and, for customers, favourites and an optional welcome code, then hands them to `SessionBridge` (client), which writes a tiny external store (`lib/store/session.ts`). `useSession()` returns `{ ready, viewer, favorites }`. Until `ready`, the header/tab-bar avatar shows a **same-size skeleton** (no layout shift). After sign-in/out the client calls `router.refresh()` so the layout re-runs.
- **Client-only state** (`localStorage`, key `ladentelle:v2`): `cart` (slug + quantity) and guest `favorites`. Nothing else. The v1 key is read once to carry the cart over, then deleted.
- **Prices are never computed on the client.** `useQuote` (debounced `quoteCart`) drives cart and checkout. While the first quote is pending the summary shows a skeleton and a clearly labelled **"Estimation"** (unit prices from the DTO, no fee, no discount); it is replaced by the server figures. Header and floating pill show **item counts only**.
- **Checkout** keeps the same fields; `placeOrder` errors are mapped by `ErrorCode` to inline field errors or French toasts (§5).

## 4. New and changed states

| Surface | States designed |
|---|---|
| **Ordering banner** (closed / paused) | Slim strip under the header, `surface-container-high` with a clock icon; message from the server ("Nous sommes fermés. Réouverture demain à 11:30" / the owner's pause text). Not dismissible (it is information, not marketing). `role="status"`. Checkout confirm button is disabled with the same message; the cart can still be built. |
| **Sold-out product** | Card image desaturated, chip "Épuisé" (`tertiary-fixed`), add-to-cart button disabled with `aria-label="… indisponible aujourd'hui"`; product page shows an inline notice and a disabled purchase bar. Cart/checkout lines flagged "Épuisé" with a "Retirer" action; confirmation stays blocked until removed. |
| **Promo field** (signed-in) | Collapsed link "J'ai un code promo" → input + "Appliquer"; chips for the customer's own codes (one tap to fill); statuses `applied` (green line with the discount), `invalid` (message from the server), loading. Guests see only the helper line (§6c). |
| **Auth** | Login (email + password, Google; Facebook removed 2026-12-01; the Google button is hidden when the provider has no credentials), signup (+ benefits list, consent link), forgot-password (neutral confirmation), reset (token), already-signed-in redirect, OAuth error from `?error=`. All errors under their field (`fieldErrors`) and a form-level alert. |
| **Tracking** | `en_attente` ("En attente de confirmation du restaurant", no ETA), `confirmee`/`preparation`/`prete`, `en_route` (map + marker + ETA), `livree`, `refusee`/`annulee` (reason + next-step CTA), polling failure ("Reconnexion…" chip, last known data stays), not-found, map fallback (static tile + French notice). |
| **Account** | Real loading skeletons, empty history/favourites/addresses with a CTA, privacy (export + typed-confirmation delete), no loyalty points, no fake-success stubs. |
| **Privacy page** | Static French document, placeholders clearly marked "À compléter" for legal review. |

## 5. Error mapping (server `ErrorCode` → UI)

`VALIDATION` → inline under the field via `fieldErrors` (`contact.phone`, `address.street`, `address.zoneId`, `promoCode`, …) + focus first invalid · `CLOSED` → banner + toast with the server message · `UNAVAILABLE` → lines flagged, toast naming dishes · `PROMO_INVALID` → promo field message (never a toast) · `RATE_LIMITED` → toast with the retry hint, button re-enabled · `UNAUTHENTICATED` → redirect to `/connexion?next=` · `NOT_FOUND` / `CONFLICT` / `INTERNAL` → toast with the server message.

## 6. Marketing principle and the four moments

**Principle: customers at ease, never pestered.** Account perks (live courier map, promo codes) are mentioned only where they become relevant, once, in the page's own voice. No pop-ups, no sticky banners, no home-page campaign, no repeated nagging. Each non-inline moment is dismissible and remembered (`localStorage`, key per context) so it never returns for that context. Copy talks about what the customer gets, never about what is "locked".

| # | Where | Exact copy (French) | Behaviour |
|---|---|---|---|
| a | Guest `/suivi`, in place of the map | Line: **« Créez un compte pour suivre votre livreur sur la carte »** · button **« Créer un compte »** (to `/connexion?mode=inscription&next=<this tracking path>`) | A calm, blurred static-map teaser (no courier data in the DOM). The timeline and ETA stay fully visible. Inline, not dismissible (it is the page's content). After sign-in `claimGuestOrder` attaches the order and the map unlocks. |
| b | Guest `/commande/confirmation`, one card under the order summary | Title **« Suivez votre livreur en direct »** · text **« Avec un compte gratuit, la carte en temps réel et vos codes promo s'ajoutent à cette commande. »** · button **« Créer un compte »** · secondary **« Plus tard »** | Dismissible; dismissal stored per order (`ladentelle:hint:confirmation`). Not shown to signed-in customers. |
| c | Guest checkout, one helper line under the (absent) promo field | **« Les codes promo sont réservés aux membres. »** + link **« Créer un compte »** | Inline text, no box, no icon colour fanfare. |
| d | `/connexion` signup tab, short list above the form | **« Un compte, c'est : »** · « Votre livreur sur la carte, en direct » · « Un code de bienvenue pour votre première commande » · « Vos adresses et vos favoris retrouvés partout » | Plain list with small icons; shown only on the signup tab. |

**Welcome code, quietly.** After sign-up a single toast says **« Bienvenue ! Votre code de bienvenue : BIENVENUE-XXXX »** with the description « Il vous attend à l'étape de commande. » (shown once, only when a personal code exists; a short-lived cookie set by the signup form tells the server layout to look for it). The same code is listed in the account (« Mes codes promo ») and offered as a chip in the checkout promo field.

## 7. Tracking design

- **Account owner:** timeline from real step times, ETA (relative via `serverTime`), courier first name + vehicle, handover code, **MapLibre GL + MapTiler** (`NEXT_PUBLIC_MAPTILER_KEY`, style `streets-v2`): restaurant and destination pins, the courier marker moving smoothly between polled positions. Movement = `requestAnimationFrame` interpolation of the marker's lng/lat (MapLibre applies it as a CSS transform), ~1.2 s per hop, **disabled under `prefers-reduced-motion`** (the marker jumps). Attribution stays visible (compact control). The map is created lazily (`next/dynamic`, `ssr: false`) so MapLibre's ~800 KB never loads on other routes.
- **Fallbacks:** no key or no WebGL → the original static tile `map-alger.png` with the SVG route overlay and a one-line French notice (« Carte en direct indisponible sur cet appareil. »).
- **Guest:** the same page minus courier, position and map; the blurred teaser sits in the map's footprint (same height, so the layout does not change when an account unlocks it).
- **Polling:** `GET /api/orders/[id]/tracking` every 7 s while the tab is visible, paused when hidden (`visibilitychange`), stops on `livree`/`refusee`/`annulee`, exponential back-off on failure with a "Reconnexion…" chip. The first paint uses the server-rendered `OrderDTO` so there is no spinner.
- **Customers call the restaurant, never the courier:** « Appeler le restaurant » (`tel:`) replaces "Appeler / Message" on the courier card.

## 8. Accessibility and responsive floor

- 32 px+ tap targets (44 px on primary mobile actions), visible `:focus-visible`, every icon-only button has `aria-label`, forms use `Field` (label + `aria-describedby` + `aria-invalid`), errors are `role="alert"`, toasts `aria-live` (do not steal focus), sheets trap focus and close on Escape (existing `Sheet`).
- Status is never colour-only: every status pill carries an icon and text.
- Mobile-first down to 320 px; verified at 320/360/390/768/1024/1280/1440.
- `prefers-reduced-motion`: Motion's `reducedMotion="user"`, the view-transition slide is dropped by the existing CSS, the map marker teleports.

---

## Update 2026-12-11 (replaces conflicting points above)

Mobile-first, photo-led, little text.

- **Cards:** photo on top (5:4, flush to the card edges, 8 px corners). Phones: compact 2-up card. Desktop (1024 px+): the original sizing, 4 columns, 24 px gaps in a `max-w-7xl` container (cards ~286 px) on both the home page and the menu. Tablets (640-1023 px): framed cards in as many columns as fit (min 11.5 rem), so they stay about 185-260 px wide and never stretch. Constants in `components/product/grid.ts`.
- **Hero:** headline, one button, one photo. Nothing is printed over the photo.
- **Navigation:** Accueil, La carte, Suivi. Account, cart and language sit beside it.
- **Menu page:** search plus one "Filtres" button. Category, preferences and sort live in a bottom sheet (phone) or side panel (desktop). Applied filters show as removable chips.
- **Checkout:** one page (contact, address, order). Cash on delivery only, no payment choices.
- **Photos:** hero from the restaurant's Instagram, dishes from `public/images/menu`. A dish without a photo shows its category icon and the card keeps the same height.
- **Privacy page:** French only until an Arabic legal text is reviewed.

## Tracking map route (2026-12-11)

- The road route is an ochre thread edged in emerald (`map-colors.ts`); the stretch the courier has covered turns solid emerald.
- One orchestrated moment: the route draws itself from the restaurant to the door. After that, motion only follows the courier (glide along the streets, soft pulse). Reduced motion skips all three.
- Without a route (no `ORS_API_KEY`, timeout, error) the straight dashed line stays.
- The camera is deliberately zoomed out (150 px top margin for the status card, max zoom 14.5) so the whole delivery reads with its neighbourhood.

## Product cards and the options pop-up (2026-12-12)
- **768 px and up:** framed card (`FramedCard` in `components/product/ProductCard.tsx`): 4:3 photo with badge, name, two-line description, ochre price tag ("dès" when sized) and a round action. Single-price dishes get a "+" that becomes a − n + stepper; dishes with sizes or a pop-up get a "Choisir" pill with the cart count.
- **500–767 px:** compact card in a 3-column grid, photo at 4:3, so cards never stretch wide at a fixed height. **Below 500 px:** compact card, 2 columns.
- **Pop-up** (`ProductOptionsSheet`): photo, badge, sizes with prices, quantity and one "Ajouter" button with a preview total (the server re-reads prices). Bottom sheet below 640 px, centred card 640–767 px, photo beside options from 768 px and on a phone turned sideways.
- **Admin control:** product editor, "Fenêtre de choix" (`products.popup_mode`): `auto` (pop-up for sized dishes, direct add otherwise), `popup` (always a pop-up, quantity only for single-price dishes), `page` (the button opens the dish page).
