# Admin ops screens — design decisions (ADMIN_OPS_UI)

Skills applied before any code: `ui-ux-pro-max` (touch targets, feedback, state clarity, reduced motion,
offline messaging, forms) and `frontend-design` (plan, review against the generic-default list, build,
critique). This builds on `docs/design/admin.md`: same tokens, same kit (`components/admin/ui/**`), same
status-colour map (`ORDER_STATUS_STYLE`). Nothing here introduces a colour, a font or a radius of its own.

## 1. Who uses it, on what

| Screen | Who | Device | Distance / hands |
|---|---|---|---|
| Order board `/admin/commandes` | kitchen, manager, owner | landscape tablet 1024 × 768 propped in the kitchen; laptop 1280/1440 at the pass | read from ~1 m, wet or gloved hands, always on |
| Order detail + ticket | manager, owner, kitchen | laptop, tablet | at arm's length, printer next to it |
| Courier `/admin/livraisons` | courier (owner/manager for their own runs) | phone 360–412 px, one hand, outdoors, on a scooter's holder or in a pocket | thumb only, bright sun, flaky network |

Product decisions taken with the owner (2026-11-28, logged in ORCHESTRATION §9): ETA presets
**20 / 30 / 45 / 60 min** (+ custom 5–180); urgency **3 min amber / 6 min red** for a pending order,
**20 / 35 min** for the others; refusal reasons **Plat épuisé / Trop de commandes / Zone hors service /
Autre** (+ free text).

## 2. Board layout: options and choice

### Option A — kanban columns by status
```
┌ sidebar ┬ En attente │ Confirmée │ En cuisine │ Prête │ En livraison ┐   content width at 1024 px
│ 15 rem  │  ▢▢▢       │  ▢▢       │  ▢▢        │  ▢    │  ▢▢          │   = 784 px → 5 columns of ~150 px
└─────────┴───────────────────────────────────────────────────────────┘
```
Rejected: with the fixed 15 rem sidebar the tablet has 784 px of content, so five columns are ~150 px wide:
dish names wrap to three lines, the total and the buttons do not fit, and nothing is readable from a metre.
Horizontal scrolling would hide the "En attente" lane, the only one that needs an immediate decision.

### Option B — one prioritised list, no grouping
Rejected: a pending order and an order en route look the same, and the eye has to read every card to find the
one that needs a decision.

### Option C (chosen) — status bands, decision lane first, a filter bar on top
```
Laptop 1440 (content 1190 px)                              Tablet 1024 landscape (content 784 px)
┌ Commandes · 7 actives          [Son ●][Notif][Écran]  ┐   ┌ Commandes · 7 actives                         ┐
│ [Pause ◐ Commandes en ligne]  [Plats épuisés]          │   │ [Son ●] [Notif] [Écran]  [Pause ◐] [Plats]    │
│ ┌ bandeau d'alerte: 2 nouvelles commandes [Vu] ──────┐ │   │ ┌ bandeau d'alerte ──────────────────────────┐│
│ [Toutes 7][En attente 2][Confirmée 1][En cuisine 2]…   │   │ [Toutes 7][En attente 2][Conf.][Cuisine]…     │
│ [Rechercher…]  [☐ Sans livreur]                        │   │ [Rechercher…]  [☐ Sans livreur]               │
│ En attente 2   ── decision lane, 2 large cards ──      │   │ En attente 2                                  │
│ ┌LD-90101 0:42┐ ┌LD-90102 3:10┐                        │   │ ┌LD-90101 0:42───────┐┌LD-90102 3:10─────┐   │
│ │ Hydra       │ │ Dély Ibr.   │                        │   │ │ …                  ││ …                │   │
│ │ [Accepter][Refuser]         │                        │   │ │ [Accepter] [Refuser]││                  │   │
│ En cuisine 2  ┌─┐┌─┐┌─┐  (3 columns)                    │   │ En cuisine 2   ┌──┐┌──┐ (2 columns)         │
└────────────────────────────────────────────────────────┘   └──────────────────────────────────────────────┘
```
Why: reading order follows the lifecycle (§3.2) top to bottom, the lane that needs a human decision is always
on top and visually the heaviest, and the grid adapts (`auto-fill, minmax(19rem, 1fr)`) without horizontal
scroll. Counts live on the filter chips so a band can be isolated in one tap (kitchen tablet: "En cuisine"
only). An empty band disappears (no "0" clutter); a fully empty board shows one calm empty state.

## 3. Card anatomy

```
┌──────────────────────────────────────────────┐
│ LD-90101                    ⏱ 3:10  ⚠ Urgent │  id: headline-sm 700 tabular · age timer: tabular, icon + word
│ ◉ En attente         Hydra · client invité   │  StatusBadge (icon + label) · commune · account/guest
│ ──────────────────────────────────────────── │
│ 2 × Rechta                                   │  quantity bold tabular, name body-md
│ 1 × Chorba     « sans piment »               │  note on its own line, ochre left rule (read by the pass!)
│ ──────────────────────────────────────────── │
│ 3 150 DA        Monnaie : 2 000 DA           │  total: label-lg 700 tabular nowrap · change preference
│ 🛵 Mehdi K.   (or "Pas de livreur" if prête) │  courier chip
│ [ ✓ Accepter ]   [ ✕ Refuser ]       Détail  │  ≥ 48 px buttons on touch, 44 px on desktop
└──────────────────────────────────────────────┘
```
Order id and timer are the two things readable at 1 m: both use the largest label of the card and tabular
figures so the timer never jitters. No middle-dot strings, no uppercase tracking, no avatar circles.

### Urgency (colour + icon + word, never colour alone)
| Level | Pending (`en_attente`) | Other active statuses | Card treatment |
|---|---|---|---|
| normal | < 3 min | < 20 min | plain border |
| attention | 3–6 min | 20–35 min | ochre left bar 4 px + icon `schedule` + "Attention" in the timer chip |
| urgent | ≥ 6 min | ≥ 35 min | red left bar + `error` icon + "En retard" in the timer chip |
`en_route` has no urgency (the customer-facing ETA lives on the detail). Thresholds are constants in
`components/admin/ops/urgency.ts` so they can change in one place.

## 4. The new-order moment (the memorable element)

A pending order is the only time the board is allowed to be loud. One orchestrated moment:
1. a short two-note chime (`public/sounds/new-order.wav`) repeats every 6 s until acknowledged;
2. the card enters the decision lane with a single soft ochre pulse (opacity of a ring overlay, 1.2 s, looped
   until "Vu"; reduced motion → a static thick ring instead of a pulse);
3. a banner above the filters reads "2 nouvelles commandes" with one big **Vu** button (acknowledges all),
   each card also has its own **Vu**;
4. a browser notification (if allowed) says "Nouvelle commande LD-90101" with commune and total;
5. the tab title becomes "(2) Commandes" so a covered tablet is still recognisable.
Acknowledging stops the sound and the pulse for that order only; accepting or refusing acknowledges too.
Everything else on the board stays quiet.

### Alert controls (header, three explicit toggles)
- **Son** — "Activer le son" / "Son activé". Persisted per device (`localStorage`). Browsers block audio
  until a gesture: the control is the gesture; when the preference is on but the browser still blocks playback
  (after a reload) the control turns into a warning chip "Son bloqué, touchez pour réactiver". Sound off is
  always visible (struck-through speaker + the word "Son désactivé") so nobody believes the board will ring.
- **Notifications** — asked only on that button, never on load; denied state explains how to re-enable.
- **Écran allumé** — Screen Wake Lock (default on for touch devices, off on laptop), re-acquired when the tab
  becomes visible again.
Acknowledged ids are kept in `localStorage` (capped), so reloading the tablet does not make every pending order
ring again, while a pending order nobody has seen always rings.

## 5. Connection states of the board
`Chargement` (skeleton) → `En direct` (quiet dot + "Mis à jour il y a 3 s", tabular) → `Reconnexion…`
(ochre strip under the header, polling continues with exponential backoff 5 → 10 → 20 → 40 → 60 s, last known
data stays on screen, greyed timestamp) → `Session expirée` (401/403: one button to sign in again, polling
stops). Hidden tab: polling stops; on return the board refetches at once with the old cursor, so orders that
arrived meanwhile still ring. The age timers run on a 1 s clock (`useNow` external store, server snapshot 0, so
nothing reads `Date.now()` during prerender).

## 6. Order detail `/admin/commandes/[id]`
```
┌ ← Commandes                                            [🖨 Ticket] ┐
│ LD-90101   ◉ En attente    Reçue à 19:42                           │
│ ┌ Articles ─────────────────────────┐ ┌ Actions ───────────────────┐│
│ │ 2 × Rechta         2 400 DA       │ │ [Accepter] [Refuser]       ││   only transitions allowed for
│ │   « sans piment »                 │ │ Livreur: [Assigner]        ││   status + role
│ │ Sous-total / Livraison / Code     │ │ [Annuler la commande]      ││
│ │ Total                3 150 DA     │ ├ Client ────────────────────┤│
│ │ Monnaie : 2 000 DA                │ │ Amine B. ☎ 550 48 92 11    ││   tel: link
│ └───────────────────────────────────┘ │ Hydra, rue …  instructions ││
│ ┌ Historique ───────────────────────┐ └────────────────────────────┘│
│ │ 19:42 En attente · Client         │                               │
└──────────────────────────────────────────────────────────────────────┘
```
Phone: one column, actions first. Refusal and cancellation reasons are displayed in a red-tinted note under the
status. The handover code never appears on this screen (the server does not send it to staff).

## 7. Print ticket (80 mm thermal)
`/admin/commandes/[id]/ticket` shows a paper-width preview and an **Imprimer** button (`window.print()`).
`@page { size: 80mm auto; margin: 0 }`; only `.ops-ticket` is visible in print (everything else
`visibility: hidden`), 72 mm printable width, pure black on white (the stylesheet uses the `black` / `white` keywords: tokens would print as grey on a
thermal printer, and no hex value enters a component), Plus Jakarta Sans (no monospace), weights carry hierarchy.
Print rules are scoped with `body:has(.ops-ticket)`: everything that is not the ticket or one of its ancestors is
`display: none` and the ancestors lose the admin shell's layout, so no blank pages and no sidebar offset.
```
        LA DENTELLE
     Hydra, Alger
 ────────────────────────
        LD-90101            ← 28 pt, bold
   Livraison · 19:42
 ────────────────────────
 2 ×  Rechta        2 400
      « sans piment »
 1 ×  Chorba          750
 ────────────────────────
 Sous-total         3 150
 Livraison            600
 Total          3 750 DA   ← bold, 14 pt
 Monnaie : 2 000 DA
 ────────────────────────
 Amine B.
 550 48 92 11
 Hydra, rue …, bât. B
 Instructions : …
 ────────────────────────
 Mehdi K. (livreur)
```
The handover code is never printed, never fetched, never in the DOM of this page.

## 8. Courier screen (phone, one hand)
Flow: **Prête** (go to the restaurant) → **Récupérée** (pick-up; GPS sharing starts, ask permission at that
tap) → **en route** (call, route, share) → **Livrée** (4-digit keypad) → card disappears with a success toast.
```
┌ Mes livraisons              ● En direct ┐
│ ┌ Partage de position actif ─────────┐ │   persistent, sticky; "Arrêter" button
│ │ ◉ précision 12 m · envoyé il y a 4 s│ │
│ ┌ LD-90101  ◉ En livraison ──────────┐ │
│ │ Hydra · rue …, bât. B              │ │
│ │ À encaisser 3 750 DA · Monnaie 2 000│ │   what the courier needs at the door
│ │ [☎ Appeler] [↗ Itinéraire]         │ │   48 px, tel: and maps links
│ │ [   Livrée — saisir le code   ]    │ │   full width primary
│ ┌ LD-90102  ◉ Prête ─────────────────┐ │
│ │ [   Récupérée   ]                  │ │
```
States: loading, empty ("Aucune livraison pour le moment" + explanation), offline strip, GPS denied (how to
re-enable in the browser settings), unavailable, weak accuracy (> 100 m), stale position (> 30 s without a
fix), wrong code (inline, field cleared), rate-limited message from the server shown as is.
Handover keypad: 3 × 4 grid of 64 px keys, backspace, big digit boxes, `Confirmer` enabled from 3 digits,
physical keyboard also works. Sharing stops on delivery (when no `en_route` order is left), on leaving the screen
(`useOnHide` + unmount) or with the stop button.
**Limitation (documented, not hidden):** a web page cannot keep GPS running with the screen off or the browser in
the background (iOS Safari suspends it; Android Chrome throttles it). The screen shows "Gardez cet écran ouvert"
and the Wake Lock keeps the display on while the page is in front. Opening the maps app for "Itinéraire" sends our
page to the background: the position pauses and resumes when the courier comes back (the "Position interrompue"
state tells them).

## 9. Colour, type, space (all tokens)
| Role | Token |
|---|---|
| Card | `surface-container-lowest`, `outline-variant/50` border, no shadow at rest |
| Urgency bars | attention `secondary`, urgent `error` |
| New-order ring | `secondary` |
| Alert banner | `secondary-container` / `on-secondary-fixed` |
| Offline / reconnecting strip | `secondary-container` |
| Order id | `headline-sm`, `tabular` · timer `label-lg` bold tabular · item lines `body-md` · notes `body-sm` italic-free |
Densities from `--adm-*`; kitchen controls add `min-h-12` (48 px) on `pointer: coarse`.

## 10. Rejected as generic (review against the frontend-design list)
- Kanban with identical tiny cards (see §2); a neon "NEW" badge; a bell icon with a red dot as the alert.
- A KPI header on the board; gradient hero; icon-in-a-circle on every card.
- Eyebrow labels, `01/02/03`, `→` on buttons, middle-dot metadata strings: the card lists facts on separate lines.
- Toast for every poll; only user actions toast.
- Emoji in the notification or the ticket.

## 11. Implementation notes
- `components/admin/ops/*` is client code; pages are thin server components (`pageGate` → read → view). The first
  board snapshot is read on the server (`getOrderBoard`), then the client polls.
- Polling is a Route Handler GET (`/api/admin/feed`), never a Server Action (actions are sequential).
- Actions use `useAdminAction` with `refresh: false` on the board and refetch the feed instead of `router.refresh()`.
  The detail page refreshes every 10 s while visible (`use-visible-refresh.ts`) and after each action.
- **Dialogs stay mounted.** The kit's `Dialog` calls `useOnHide(onClose)`, which React StrictMode's dev-only simulated
  unmount triggers, so a dialog that mounts already open closes at once. Every ops dialog is therefore always mounted
  and toggled through `open`; its state is reset by changing a `key` 300 ms after it closed (never while open).
- `useNow` is local to the ops folder (the storefront one pulls the cart store into the admin bundle).
- `[id]` pages export `instant = false` (Next 16 fix for the root layout's `usePathname` on a dynamic route with no
  `generateStaticParams`).
- The board does not use MapLibre. The courier mini-map is **not built**: `BoardOrderDTO` carries no destination
  coordinates (change request CR-4 in ORCHESTRATION §8).
- Kitchen scoping is a UI rule: the feed still returns `courier` for every order (the server contract), the board
  simply does not render courier or assign controls without `orders:assign`.
- Notifications: polling stops in hidden tabs by design, so a notification can only fire while the window is visible
  but not focused (a covered tablet or laptop window). A fully hidden tab cannot ring. Keep the board in front on the
  kitchen tablet (the Wake Lock helps).
- Sound: `public/sounds/new-order.wav` (48 KB, 22.05 kHz mono), synthesised for this project from two decaying sine
  partials (E5 then A5): no third-party material, dedicated CC0 (`public/sounds/LICENCE.txt`).
