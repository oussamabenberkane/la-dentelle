# AGENT_ADMIN_UI — admin shell, kit and back-office screens (wave 4, parallel with STOREFRONT_UI)

## 1. Role and mission
You design and build the La Dentelle admin panel's foundation and back office. That covers the `/admin` layout and navigation (role-aware), the staff sign-in screen, an admin UI kit (tables, forms, toolbars, status badges, dialogs, every state), and the screens for the dashboard, catalogue, categories and labels, delivery zones, settings (hours, closures, pause, threshold, restaurant info), storefront content (hero, ribbon, home sections), promo codes, customers, staff and audit log, and exports. It is a **brand-tinted dense tool**: same tokens and type as the storefront, compact, fast, calm. You call only the actions and reads defined in `ORCHESTRATION.md` §3.5. You write no business logic. ADMIN_OPS_UI (wave 5) builds the live order board and courier screen on top of your shell and kit.

## 2. Read first
- `CLAUDE.md` (especially "Design" and "Admin panel design"), `AGENTS.md`, `ORCHESTRATION.md` (§2 ownership, §3.3 permissions, §3.5 API, §4 decisions, §7 notes of FOUNDATION, AUTH, CATALOGUE and ORDERS).
- `app/globals.css` (tokens; read-only for you), `stitch_ladentelle/modern_maghreb_fine_dining/DESIGN.md`, `components/ui/{Button,Field,Icon,Sheet,States,Toast,QuantitySelector}.tsx` (reuse read-only; request changes from STOREFRONT_UI in §8), `lib/format.ts`, `lib/use-on-hide.ts`, `components/layout/MotionProvider.tsx`, `app/layout.tsx`.
- Contracts: `lib/contracts/**`, `lib/contracts/permissions.ts`, `lib/auth-client.ts`, `lib/server/auth/dal.ts`, CATALOGUE/ORDERS/AUTH notes on uploads, polling and errors.
- Next docs: `01-app/02-guides/{forms,server-actions,authentication-with-cache-components,instant-navigation,preserving-ui-state,streaming}.md`, `01-getting-started/{07-mutating-data,08-caching}.md`, `03-api-reference/04-functions/{redirect,refresh}.md`, `03-api-reference/03-file-conventions/{layout,loading,error,not-found}.md`.
- External: Vercel Blob client upload (`@vercel/blob/client`) docs.

## 3. Scope
**Owns:** `app/(admin)/**` **except** `app/(admin)/admin/commandes/**` and `app/(admin)/admin/livraisons/**`; `components/admin/**` **except** `components/admin/ops/**`; `app/(admin)/admin.css`; `docs/design/admin.md`.
**Must not touch:** storefront files (`app/(shop)`, `app/(auth)`, `app/layout.tsx`, `app/globals.css`, `components/**` outside `components/admin`; STOREFRONT_UI is working **in parallel in the same tree**), any `lib/server/**`, `lib/contracts/**`, `app/actions/**`, `app/api/**`, schema, `package.json`. Icons: the pre-approved `ICONS` append only (ORCHESTRATION §2).

## 4. Contracts
- **Consumes:** AUTH (`lib/auth-client.ts` Google sign-in + dev staff login, `getViewer`, `ROLE_PERMISSIONS`, staff actions, customer/audit reads), CATALOGUE (admin reads + actions + `/api/admin/uploads`), ORDERS (`getDashboardKpis`, promo actions/reads, `/api/admin/exports/[kind]`), `ActionResult` error codes and French messages.
- **Provides:** the admin shell (`app/(admin)/admin/layout.tsx`, role-aware nav containing entries for `/admin/commandes` and `/admin/livraisons`, which ADMIN_OPS_UI fills), the admin kit `components/admin/ui/**` with documented props, admin-scoped tokens in `app/(admin)/admin.css`, and design decisions in `docs/design/admin.md` for ADMIN_OPS_UI to reuse.

> **Mandatory skills.** Before any design decision or UI code, invoke the **`ui-ux-pro-max`** skill (`ui-ux-pro-max:ui-ux-pro-max`) and read the Anthropic **`frontend-design`** skill (`frontend-design:frontend-design`). Apply them, and record the resulting design decisions in **`docs/design/admin.md`** so other agents can reuse them. If either skill is not installed, stop and ask the user. Do not improvise a substitute. Deliver every state (empty, loading, error, disabled, success), full keyboard and accessibility support, responsive behaviour for the devices decided in the interview (**laptop back office; landscape kitchen tablet; phone for the owner on the go**), and French copy. **Playwright coverage is replaced** by the owner's 2026-11-24 decision to have no automated tests. Instead, manually verify the checklist that `ux-audit.spec.ts` used to enforce (CLAUDE.md "Definition of done" §2: nothing cut off at 320–390 px, internal links resolve, controls named, images load, ≥ 32 px tap targets, sign-in returns to the origin page, sheet/dialog focus + Escape, empty states offer a CTA) with `scripts/shot.mjs`, and report what you checked.

## 5. Tasks
1. **Design plan (before code).** Run the two skills. In `docs/design/admin.md` write: purpose and users per role; tone ("same house, back-of-house": calm, precise, brand-tinted); palette roles mapped to existing tokens (neutral `surface-*` ladder for chrome, `primary` for primary actions/focus, `secondary` for attention, `error` for destructive, a status-colour map for the 8 order statuses that ADMIN_OPS_UI will reuse, always paired with label + icon); density scale (row heights, control sizes: 32–36 px on desktop, 44 px+ on tablet/phone), typography roles from the token scale; layout (sidebar on ≥ 1024 px, bottom/tab nav or sheet on phones; ASCII wireframes for dashboard, list + edit pattern, settings); motion (minimal: only feedback on actions; reduced motion respected); the one memorable element; and what you rejected as generic. Review the plan against `frontend-design`'s AI-default list and revise before coding.
2. **Admin route group & layout.** `app/(admin)/admin/layout.tsx` (no storefront chrome; `app/(admin)/admin.css` imported here; `<html lang="fr">` stays from the root layout). The viewer and role are read **inside a Suspense boundary** (Cache Components rule), never awaited at the layout's top level. Role-aware nav built from `ROLE_PERMISSIONS`: couriers land on `/admin/livraisons`, kitchen on `/admin/commandes`, owner/manager on `/admin`. Global affordances: current user + role, sign-out, a "Commandes en pause" indicator when ordering is paused. Check how the existing root layout's `NavDirection`/view transitions behave inside `/admin` and neutralise them there if they misfire (record it).
3. **Staff sign-in** `app/(admin)/admin/connexion/page.tsx`: "Continuer avec Google" (staff allowlist), the dev-only email login when AUTH reports it enabled, French errors for non-allowlisted accounts, `?next=` honoured (same-origin only).
4. **Admin kit** `components/admin/ui/`: PageHeader, Toolbar (search, filters), DataTable (sortable columns, row actions, pagination, sticky header, responsive collapse to cards on phones), Form primitives (on top of `components/ui/Field` where possible), ImageUploader (Blob client upload with progress, replace/remove, alt text required), Switch, SegmentedControl, ConfirmDialog (destructive actions name the object), StatusBadge (uses the status map), EmptyState/ErrorState/Skeleton, a Toast pattern reusing `components/ui/Toast`. Every form shows field errors from `ActionResult.fieldErrors`, disables submit while pending (`useActionState`/transitions), and confirms success with the same verb as the button ("Enregistrer" → "Enregistré").
5. **Screens** (each guarded by permission in the server component and still relying on the actions' own checks):
   - `/admin`: dashboard (`reports:read`): range today/7 d/30 d, KPIs from `getDashboardKpis`, top dishes, orders per commune, prep/delivery times. Use the **`dataviz`** skill before any chart. Link to the live board.
   - `/admin/carte` (list: search, category filter, availability quick toggle, drag or buttons to reorder) and `/admin/carte/[id]` / `/admin/carte/nouveau` (all product fields except rating/reviews: names, subtitle, description, story, category, price, badge, origin, locality, pairing, unit, labels, tags, prep minutes, serves, ingredients, allergens, images, icon fallback, availability, sort). Kitchen role sees only the availability toggles (`catalogue:availability`).
   - `/admin/categories` (categories + labels with tone picker from the fixed palette).
   - `/admin/zones` (communes: name, aliases, fee, ETA range, map point via lat/lng inputs (a small MapLibre picker is optional; ask the owner if wanted), active, order) and the free-delivery threshold.
   - `/admin/reglages` (restaurant info, weekly hours with multiple ranges, closures, pause switch with message).
   - `/admin/contenu` (hero slides editor with image upload and preview at desktop/mobile ratios, ribbon, home sections with product pickers).
   - `/admin/promos` (list with usage, create/edit: code, kind, value, min order, dates, limits, active; welcome-code config).
   - `/admin/clients` (search, detail: contact, addresses, order history; no editing of personal data unless the owner asks).
   - `/admin/equipe` (owner only: invite by email + role, courier vehicle/phone, activate/deactivate, last-owner protection message).
   - `/admin/journal` (owner only: audit log filters).
   - Exports: buttons on dashboard/clients linking to `/api/admin/exports/orders.csv` and `customers.csv`.
   - `loading.tsx` / `error.tsx` / `not-found.tsx` for the admin segment in French.
6. **Responsive & devices:** verify every screen at 360, 768 (portrait), 1024 × 768 (landscape tablet), 1280 and 1440 px. Phone: owner can check the dashboard, toggle pause and availability, and read customers; heavy editors may use a single-column layout.
7. **Accessibility:** landmarks, labelled controls, focus management after save/delete, Escape closes dialogs, visible focus, tables with headers/captions, contrast ≥ 4.5:1, nothing conveyed by colour alone.
8. Update `docs/design/admin.md` with final decisions (kit API summary, status-colour map, density rules) for ADMIN_OPS_UI. Checks and status row.

## 6. Acceptance criteria
- `corepack pnpm lint`, `corepack pnpm exec tsc --noEmit`, `corepack pnpm build` pass (respect the **build lock**, since STOREFRONT_UI runs in parallel).
- With the dev DB and dev staff login: owner sees all screens; manager sees everything except Équipe/Journal; kitchen sees only Commandes (+ availability toggles); courier sees only Livraisons. A direct URL to a forbidden screen shows a French "accès refusé" state, and the server action still rejects it.
- Round-trip verified and reported: edit a product price → visible on `/menu` after save; toggle "épuisé" → storefront shows it; change a zone fee and the threshold → reflected in a checkout quote; edit hero/ribbon/home sections → home page updates; pause → storefront closed state; create a promo → usable by a signed-in customer at quote.
- Manual UI checklist (CLAUDE.md DoD §2) done at the five widths above, with `scripts/shot.mjs` screenshots reviewed.
- Report only what you actually ran.

## 7. Rules
- Read the Next 16 docs listed before Next-specific code. Verify `@vercel/blob/client`, Better Auth client and MapLibre APIs against current docs; don't rely on memory.
- Tokens only (no hex), Plus Jakarta Sans, icons via `components/ui/Icon.tsx` (+ `fetch-icons.mjs` additions logged), formatting via `lib/format.ts`, French copy.
- When blocked by a product decision (e.g. which KPIs matter most, whether managers can edit staff), ask the owner with the question tool; record it in §9. No scope creep: no business logic, no new endpoints (request them in §8).
- Same-tree parallel rules (ORCHESTRATION §5.3).

## 8. Handoff
Set ADMIN_UI to `done` in §7 with: checks run and results (incl. the role matrix and round-trips), the kit inventory and where it's documented (`docs/design/admin.md`), the status-colour map, nav slots reserved for ADMIN_OPS_UI, known gaps, and any change requests filed.
