# Admin panel — design decisions (ADMIN_UI)

## 0. 2026-12-12 redesign: "Sage" (supersedes §2 tone and the shared-token rule below)

Owner decision: the admin gets its own visual direction, separate from the storefront. Reference: Forest
Admin (sage and lime greens on olive ink) and Alma (sage on cream).

- **Tokens:** all in `app/[lang]/(admin)/admin.css`, scoped to `.admin-root` (`--adm-*`). The shared Tailwind
  names (`bg-primary`, `surface-container-*`, …) are remapped to the Sage palette inside `.admin-root` only;
  the storefront never sees them. `.adm-storefront` restores the shop's colours for previews.
- **Palette:** meadow canvas `#f1f3ea`, paper panels `#fbfcf7`, pale sage chrome `#e3e9d3`, lime `#d4ec8c`
  for "you are here" and the revenue ledger, moss `#46591c` for primary actions, olive ink `#22281a` for text.
  Honey, clay and red stay for order states (always with an icon and a word).
- **Type:** Plus Jakarta Sans only (no serif, owner decision 2026-12-12). Titles and big figures are set heavy
  and tight (`.adm-page-title`, `.adm-figure`).
- **Shape:** pills for buttons, nav items, chips and segmented controls; 18 px panels (`.adm-panel`); bottom
  sheets on phones. No left accent bars, no dotted rings: urgency and state use a word, an icon and a fill.
- **Native controls:** checkbox, radio, select popup, scrollbars and menus are drawn in `admin.css`.
- **Sidebar order (most used first):** Service, Carte, Clients et équipe, Boutique. The nav scrolls; brand,
  service state and account stay pinned. Rail between 1024 and 1279 px (or by choice, key `[`).
- **Rail:** below 1280 px (or by choice, key `[`) the sidebar is icons only. Its list scrolls on its own and
  tooltips are `position: fixed` (placed by `ShellFrame#placeTip`) so nothing clips them.
- **Status:** every admin screen is on the Sage kit: dashboard, orders (board + detail), deliveries, menu
  and dish editor, categories, content, settings, clients, team, journal and sign-in. The 80 mm ticket
  (`ticket.css`) is unchanged.

Skills applied before any code: `ui-ux-pro-max` (accessibility, touch, forms, navigation, data tables) and
`frontend-design` (plan → review against the generic-default list → build → critique). `dataviz` is applied
to the dashboard charts (see §9). Everything below reuses the storefront tokens (`app/globals.css`) and
Plus Jakarta Sans. Admin-only additions live in `app/(admin)/admin.css`.

## 1. Purpose and users

| Role | What they do here | Device | Lands on |
|---|---|---|---|
| Propriétaire (owner) | Everything: figures, menu, content, zones, promos, team, journal | laptop, phone on the go | `/admin` |
| Gérant (manager) | Everything except Équipe and Journal | laptop | `/admin` |
| Cuisine (kitchen) | Live board, "épuisé / disponible" toggles, pause | landscape tablet | `/admin/commandes` |
| Livreur (courier) | Own deliveries | phone | `/admin/livraisons` |

The owner's phone use is the hard case: check the day's figures, flip pause, flip a dish to "épuisé", read a
customer. Those four actions must be reachable in two taps and usable one-handed. Heavy editors (product,
contenu, zones) are laptop first and collapse to one column elsewhere.

## 2. Tone — "same house, back-of-house"

Calm, precise, brand-tinted. The admin is the kitchen behind the dining room: same emerald and ochre, same
type, no hero imagery, no decoration that does not carry information. Copy is French, plain verbs, sentence
case; a button keeps its verb through the flow ("Enregistrer" → toast "Enregistré").

## 3. Palette roles (tokens only, no hex in components)

| Role | Token(s) |
|---|---|
| Sidebar / drawer chrome | `primary` background, `on-primary` text, `inverse-primary` for secondary text, `primary-container` for the active row |
| Canvas | `surface`; panels `surface-container-lowest` with a `outline-variant/50` border (no shadow at rest) |
| Table header / zebra-free rows | header `surface-container-low`; rows separated by `outline-variant/40` hairlines; hover `surface-container-low` |
| Primary action, focus ring | `primary-container` (Button `primary` variant), focus `primary-container` 2 px (global) |
| Attention (pending, warning, pause) | `secondary-container` / `on-secondary-fixed`, `secondary` text |
| Destructive and errors | `error`, `error-container`, `on-error-container` |
| Culinary only (kitchen status, labels) | `tertiary-fixed` / `tertiary` |
| Muted text | `on-surface-variant` (≥ 4.5:1 on every surface used) |

Never use colour alone: every state is colour + label + icon.

### Status-colour map (the 8 order statuses, reused by ADMIN_OPS_UI)
`components/admin/ui/StatusBadge.tsx` exports `ORDER_STATUS_STYLE` and `<StatusBadge status="…" />`.

| Status | Label (short) | Icon | Surface / text | Meaning |
|---|---|---|---|---|
| `en_attente` | En attente | `schedule` | `secondary-container` / `on-secondary-fixed` | needs a decision now (ochre = attention) |
| `confirmee` | Confirmée | `check` | `primary-fixed` / `on-primary-fixed` | accepted, not started |
| `preparation` | En cuisine | `skillet` | `tertiary-fixed` / `tertiary` | culinary work |
| `prete` | Prête | `room_service` | `primary-container` / `on-primary` | waiting for a courier |
| `en_route` | En livraison | `local_shipping` | `primary` / `on-primary` | the strongest solid: in motion |
| `livree` | Livrée | `done_all` | `surface-container-high` / `primary` | finished, quiet |
| `refusee` | Refusée | `block` | `error-container` / `on-error-container` | closed by the restaurant |
| `annulee` | Annulée | `cancel` | `surface` + `error` border / `error` | cancelled, outlined to differ from refusée |

## 4. Density scale

| Token (`admin.css`) | Desktop (fine pointer) | Touch (`pointer: coarse`) |
|---|---|---|
| `--adm-ctl-h` (inputs, selects, buttons) | 36 px | 44 px |
| `--adm-ctl-h-sm` (table-row buttons, chips) | 32 px | 40 px |
| `--adm-row-h` (table rows) | 44 px | 56 px |
| `--adm-gap` (panel padding) | 16 px | 16 px |

Type roles (existing scale): page title `headline-sm` (20/28, 700) · panel title `label-lg` · body and
tables `body-sm` (13/20) · form labels `label-md` · helper/error `body-sm` · KPI figures `headline-md` (26/34)
with `tabular-nums`. Numbers and prices always `tabular` and `whitespace-nowrap`. Never below 12 px (`label-md`);
the 10 px `label-sm` is not used in the admin. Uppercase tracked text is not used.

## 5. Layout

- **≥ 1024 px** (laptop and landscape tablet): fixed 15 rem emerald sidebar, content in a canvas with max
  width 1280 px. Sidebar groups: *Service*, *Catalogue*, *Boutique*, *Gestion* (sentence-case, quiet).
- **768–1023 px** (portrait tablet): top bar with the service strip and a "Menu" button opening a left drawer
  with the same navigation.
- **< 768 px** (phone): same top bar, plus a bottom bar of the role's four most-used destinations and
  "Plus" (opens the drawer). Tables collapse to labelled cards. Editors are one column with a sticky save bar.

```
Dashboard (≥1024)
┌ sidebar ┬──────────────────────────────────────────────────────────────┐
│ ◌ La    │ Tableau de bord                    [Aujourd'hui|7 j|30 j] [Exporter]│
│ Dentelle│ ┌ service strip: ● Ouvert · ferme à 23:00 · 3 en attente  [Ouvrir le tableau] ┐
│ Service │ ┌ one panel, 5 figures divided by hairlines ───────────────────────────────┐
│  Tableau│ │ Chiffre d'affaires │ Commandes │ Panier moyen │ Délai moyen │ Nouveaux clients │
│  Commandes ┌ Commandes par jour (bars) ───────┐ ┌ Par statut ─────────┐
│ …       │ └───────────────────────────────────┘ └─────────────────────┘
│ [Marie] │ ┌ Plats les plus commandés ─────────┐ ┌ Communes ───────────┐
└─────────┴──────────────────────────────────────────────────────────────┘

List + edit pattern (carte, promos, zones)
 PageHeader [title · count]                              [primary action]
 Toolbar    [search] [filter] [filter]                    (right: view toggles)
 DataTable  sortable headers · row actions · pagination   (phone: cards)
 ── edit page: two columns (form | side panel: état, aperçu), sticky SaveBar bottom

Settings (réglages)
 Service strip (always visible): pause + week-end switches, instant, ochre when paused
 Tabs: Horaires (hours + closures) · Livraison · Restaurant, a dot on a tab with unsaved edits
 Each form panel opens with a "Vu par les clients" line (live result, customer's words) and closes with
 its own in-panel SaveBar, so a save never carries unrelated edits.
 Hours: one row per day (switch, ranges, "Copier sur…"); a day switched off keeps its ranges for the
 session so switching back restores them. Phones stack each day: name + switch, then full-width selects.
```

## 6. Motion

Feedback only: button press scale (existing), switch thumb slide, dialog fade/scale-in (≤ 200 ms), toast
(existing), inline "Enregistré" check. Compositor-only (transform/opacity), reduced motion respected by the
global rule. No entrance animations, no page transitions: **the admin has no `<ViewTransition>` boundary**
(only the shop and auth layouts wrap one), so `NavDirection` only writes a `data-nav-dir` attribute that
nothing reads inside `/admin`; no neutralisation was needed (recorded after checking `PageTransition.tsx`).

## 7. The one memorable element

The **service strip**. It is the first thing the owner sees on every screen, in the sidebar head and the
mobile top bar: a dotted-ring "dentelle" mark and a live line — "Ouvert · ferme à 23:00", "En pause : …" or
"Fermé · ouvre demain à 11:30" — with the pause switch one tap away for roles allowed to use it. The rest of
the interface stays quiet so this is the thing that reads.

## 8. What was rejected as generic

- Neutral grey sidebar with an indigo accent, or a dark-mode admin: not this house.
- Five identical rounded KPI cards with gradient washes, icon circles and sparklines: replaced by one
  panel with five figures separated by hairlines; only the revenue figure is large.
- A tracked uppercase eyebrow above every heading, `01/02/03` markers, `→` on buttons, middle-dot meta strings.
- Zebra tables with heavy borders; modals for everything (editing happens on pages, dialogs only confirm).
- Toast for every keystroke-level event; success is confirmed at the button (verb) and by one toast.
- Pie/donut charts; a chart per KPI.

## 9. Charts (`dataviz` applied)

Two charts only: orders per day (vertical bars, one series, ≤ 30 bars; direct value on hover/focus and a
screen-reader table fallback) and status mix (a stacked proportion bar with a legend that carries the numbers).
Single hue (`primary-container`) for the main series; the statuses reuse the status map above, each with a
text label so colour is never the only channel. No gridline clutter (one baseline plus three faint ticks), no
animation on load. Zones and top dishes are tables with inline proportion bars, not charts.

## 10. Kit API summary (`components/admin/ui/**`)

Import from the file, no barrel. Density comes from `--adm-*` tokens, so every control is 36 px on desktop and 44 px on touch.

| File | Exports | Notes |
|---|---|---|
| `Btn.tsx` | `Btn`, `BtnLink`, `BtnAnchor`, `IconBtn`, `btnClasses` | variants `primary` `secondary` `ghost` `danger` `danger-solid`; `loading` disables + spinner; `IconBtn` needs `label` |
| `Fields.tsx` | `InputField`, `TextAreaField`, `SelectField`, `NumberField`, `CheckField`, `FormError`, `FieldGroup` | label + `error` (role=alert) + `hint` wired with aria; `required` adds `*` and aria-required; `NumberField` reports `number \| null` |
| `use-admin-action.ts` | `useAdminAction()` | `run(() => action(), { done, onSuccess, refresh, quiet })` returns the `ActionResult`; exposes `pending`, `fieldErrors`, `formError`, `done`, `clear` |
| `SaveBar.tsx` | `SaveBar` | sticky bar: dirty hint, error, `verb` button, "done" participle; warns on unload when dirty |
| `Dialog.tsx` | `Dialog`, `ConfirmDialog` | native `<dialog>` (focus trap, Escape, restore focus); bottom sheet on phones; `data-autofocus` marks the first focus; ConfirmDialog names the object in the title and focuses Cancel |
| `DataTable.tsx` | `DataTable`, `PaginationControls` | client-only (cell renderers are functions): sortable (`aria-sort`), sticky header, `hideBelow`, row `actions`, client pagination, cards below `md` |
| `Pagination.tsx` | `PageLinks` | server-driven prev/next that keeps search params |
| `Search.tsx` | `SearchField`, `UrlSearch` | `UrlSearch` debounces into `?q=` and resets `page` |
| `Layout.tsx` | `PageHeader`, `Panel`, `Toolbar`, `Stat`, `EditorGrid` | |
| `States.tsx` | `EmptyState`, `ErrorState`, `AccessDenied`, `Skeleton`, `PanelSkeleton`, `TableSkeleton`, `BackLink` | empty states always carry an action |
| `StatusBadge.tsx` | `StatusBadge`, `ORDER_STATUS_STYLE`, `Badge` | status map of §3 |
| `Switch.tsx`, `SegmentedControl.tsx` | `Switch`, `SegmentedControl`, `SegmentedLinks` | radiogroup with arrow keys; links variant for server filters |
| `Pickers.tsx` | `TonePicker`, `IconPicker`, `ICON_CHOICES`, `TagInput` | icons limited to the font subset |
| `ImageUploader.tsx` | `ImageUploader`, `ImageListUploader` | Blob client upload to `/api/admin/uploads`, progress, replace/remove, required alt text when `onAltChange` is given |
| `tones.ts` | `TONE_STYLE` | tone → token classes and French name |

Shell: `components/admin/shell/{nav.ts,AdminShell.tsx,ShellFrame.tsx,ServiceStrip.tsx,SignInPanel.tsx}`; page guard `components/admin/guard.tsx` (`pageGate(permission, path, { redirectDenied? })`).
Pattern for a screen: server `page.tsx` → `pageGate` → admin read → client `*View` from `components/admin/views/`.

## 11. Final decisions and deviations

- **Nav slots for ADMIN_OPS_UI**: `/admin/commandes` (`orders:read`) and `/admin/livraisons` (`deliveries:own`) are in `nav.ts` and the phone bottom bar; they 404 until wave 5. Pages there should call `pageGate` and render inside the shell; use `Panel`, `StatusBadge`, `ConfirmDialog`, `useAdminAction`. The sticky offsets are `--adm-sticky-top` and `--adm-bottom-offset`. The customer page links to `/admin/commandes?id=LD-…` (a guess, change if the ops screen uses another param).
- **Short forms live in dialogs** (category, label, zone, promo, staff invite, pause); products and content are pages.
- **Own dialog, not `components/ui/Sheet`**: Sheet depends on `lib/store/store`, which STOREFRONT_UI deletes.
- **Roles**: `/admin` redirects kitchen and couriers to their home; other forbidden URLs show "Accès refusé". Kitchen's `/admin/carte` is the availability-only board.
- **Dev owner login**: dev login only accepts `@dev.local`; set `OWNER_EMAIL=owner@dev.local` locally to test the owner role.
- **Not built**: MapLibre point picker for zones (lat/lng inputs only, owner to say if wanted); promo usage detail (`getPromoUsage` is not wired to a screen); drag-and-drop reorder (up/down buttons instead).
