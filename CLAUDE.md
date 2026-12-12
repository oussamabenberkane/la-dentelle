@AGENTS.md

# CLAUDE.md — La Dentelle

Guidance for Claude Code in this repo. **Next.js 16.4 + React 19.3 + Tailwind v4.** APIs differ from older Next.js: read the relevant guide in `node_modules/next/dist/docs/` before writing any Next-specific code.

## Project snapshot
Food ordering & delivery for **La Dentelle**, a casual family restaurant in Béjaïa (pizzas, tacos, burgers, poutines). UI in French and Arabic (RTL), prices in dinars (`1 100 DA`, NBSP grouping), cash on delivery only. Facts come from `docs/instagram-la-dentelle.md`: never invent claims.
- **Today:** the storefront and the admin panel (`/admin`) run on a real backend inside this app: Neon Postgres + Drizzle, Better Auth, Server Actions + Route Handlers. The old `localStorage` mock is gone; `lib/store` keeps only the cart and small client stores.
- The agent planning docs (`ORCHESTRATION.md`, `AGENT_*.md`, `IMPLEMENTATION_PLAN.md`) and the design references (`stitch_ladentelle/`, including its `DESIGN.md`) were removed in the 2026-12-10 clean-up. `git show 85483db^:<path>` brings any of them back. Decisions now live in `docs/design/*.md`; the colour, type and spacing tokens live in `app/globals.css`.

## Commands
The global `pnpm` shim on the owner's machine is broken ("points back at the shim"); use `corepack pnpm …` (pnpm 9.15.9 from `packageManager`).
```bash
corepack pnpm install
corepack pnpm dev                    # dev server on :3000; scripts/ assume it (override with BASE=)
corepack pnpm build                  # production build (needs the server env, see .env.example)
corepack pnpm lint                   # ESLint flat config (next core-web-vitals + typescript)
corepack pnpm typecheck              # tsc --noEmit
corepack pnpm db:generate | db:migrate | db:seed | db:studio   # db:seed skips demo data in production
```
**No automated tests.** The owner removed the Playwright e2e suite for good on 2026-12-11. Verify with lint + tsc + build + the manual checks in "Definition of done". `@playwright/test` stays only for the dev scripts below.

Dev helpers in `scripts/` (dev server on :3000):
- `node scripts/shot.mjs <path> <out.png> [desktop|tablet|mobile] [fullPage] [setupJs]`: screenshot + horizontal-overflow report. On Git Bash prefix with `MSYS_NO_PATHCONV=1`.
- `scripts/hydration-check.mjs` and `scripts/find-overflow.mjs` are debugging aids.
- `node scripts/fetch-icons.mjs` regenerates the Material Symbols subset. **After using a new icon name, add it to `ICONS` and re-run, or the glyph renders as text.**
- If the dev server shows a hydration mismatch right after an edit, restart `next dev` (stale module graph).

## Architecture map
```
app/
  [lang]/                  pages live here; proxy.ts rewrites by the ld_lang cookie, so URLs have no prefix
    layout.tsx             root: fonts, MotionProvider, Toaster, NavDirection
    (shop)/…               storefront: / menu menu/[slug] panier commande commande/confirmation compte compte/commandes suivi confidentialite
    (auth)/connexion       full-screen auth (no chrome); connexion/reinitialiser
    (admin)/admin/…        admin panel; own layout + admin.css; commandes/ livraisons/ = ops screens
  globals.css              Tailwind v4 @theme tokens (storefront + shared)
  actions/                 Server Actions ("use server"): account.ts, orders.ts, courier.ts, admin/*.ts
  api/                     Route Handlers: auth/[...all], auth/complete-google-link, orders/[id]/tracking, courier/position, account/export, admin/{feed,exports,uploads}, cron/purge-positions
components/<feature>/      client views; components/ui = shared kit; components/admin/** = admin kit
lib/
  contracts/               shared DTOs, zod schemas, ActionResult, order-status, cache-tags, permissions
  server/                  server-only domain code: db.ts env.ts audit.ts auth/ account/ security/ catalogue/ settings/ content/ uploads/ orders/ tracking/ reports/ email/
  store/                   cart + small client stores (localStorage), session bridge
  i18n/                    useT/getT, Arabic dictionary (ar/index.ts), format helpers
  format.ts                deterministic price/date/phone formatting
  catalogue.ts tracking.ts use-on-hide.ts cn.ts
db/                        schema/, migrations/, seed/ (Drizzle)
proxy.ts                   language rewrite + optimistic auth redirects only (Next 16 name for middleware)
docs/design/*.md           design decisions; docs/qa/REPORT.md = the 2026-11-28 security review
```
- Pages are thin server components rendering client `*View` components from `components/<feature>/`.
- Desktop and mobile are often **separate trees** swapped at `md:` (e.g. `MobileHome`). Per-route mobile chrome lives in `components/layout/nav.ts#mobileRoute`.
- Layout pitfalls already fixed once: grids need explicit `grid-cols-1` on mobile; never combine `hidden` with classes containing `inline-flex`; prices use `whitespace-nowrap`.

## Next.js 16 rules (read the docs first)
Docs live in `node_modules/next/dist/docs/01-app/`. Most relevant: `01-getting-started/{07-mutating-data,08-caching,09-revalidating,15-route-handlers,16-proxy}.md`, `02-guides/{authentication,authentication-with-cache-components,data-security,server-actions,forms,environment-variables,instant-navigation,preserving-ui-state}.md`, `03-api-reference/04-functions/{updateTag,revalidateTag,refresh,cookies,after,connection,cacheTag,cacheLife}.md`, `03-api-reference/01-directives/use-cache*.md`.
- `cacheComponents: true` and `partialPrefetching: true` are on. Anything reading `params`, `searchParams`, `useSearchParams`, `cookies()` or `headers()` must sit under `<Suspense>`. Product pages call `params.then()` inside Suspense. Don't `await` the session at the top of a layout; push it into a component behind a boundary.
- No `Date.now()`, `Math.random()` or `new Date()` during prerender of client components. Use the `useNow` external store in `components/orders/OrderParts.tsx` (server snapshot 0).
- `<Activity>` keeps visited routes mounted but hidden. Reset transient UI state with `lib/use-on-hide.ts`.
- `middleware` is deprecated: use **`proxy.ts`** (Node runtime). Proxy is for optimistic redirects only, never the authorization boundary.
- Cache: `'use cache'` + `cacheTag` + `cacheLife` for shared reads; `'use cache: private'` for session-derived reads; plain `'use cache'` cannot call `cookies()`. In serverless, in-memory `use cache` does not persist across instances (see `use-cache-remote.md`). Tag names come only from `lib/contracts/cache-tags.ts`.
- After a mutation: **`updateTag(tag)`** (Server Actions only, read-your-own-writes), `revalidateTag(tag, "max")` (two arguments; the one-argument form is deprecated) in Route Handlers or `{ expire: 0 }` for immediate, `refresh()` (Server Actions only) when the view depends on uncached state.
- Server Actions are POST entry points anyone can call. They are dispatched **sequentially** per client: don't parallelize them with `Promise.all`, and use Route Handlers (GET) for polling.
- A `route.ts` cannot live in the same segment as a `page.tsx`. Use `after()` for post-response work such as sending emails.
- `next/image`: `priority` is deprecated; use `loading="eager"` (+ `fetchPriority` for the hero). Remote images need `images.remotePatterns`.

## Code conventions
- Strict TypeScript; no `any`, no `@ts-ignore`. Shared types and zod input schemas come from `lib/contracts/*`.
- UI copy is written in **French** and translated to Arabic. No subtitles or marketing filler. Pages live under `app/[lang]`; `proxy.ts` rewrites by the `ld_lang` cookie, so URLs have no prefix.
  - The French string is the key: `const t = useT()` (client) or `await getT()` (server); add the Arabic in `lib/i18n/ar/index.ts`.
  - Use `useFormat()` / `getFormat()` for prices and dates, `usePath()` instead of `usePathname()`.
  - Use logical Tailwind classes (`ms-`, `pe-`, `start-`, `text-start`) so RTL mirrors. No native `<select>` or date/time inputs: use `components/ui/Select`.
  - Database names have `*_ar` columns (editable in `/admin`); empty falls back to French.
- Prices, dates, times and phones are formatted **only** via `lib/format.ts` (Algiers time UTC+1, no `Intl`/`toLocale*`).
- Colours, type, spacing and shadows are **tokens only** (`app/globals.css` `@theme`, admin extras in `app/(admin)/admin.css`). No hex values or arbitrary colours in components.
- Icons: `components/ui/Icon.tsx` (Material Symbols subset). No emoji as icons.
- Motion: `motion/react` under `MotionConfig reducedMotion="user"`; compositor-only (transform/opacity, never `transition-all` or animating width/left/top). Page transitions use `<ViewTransition>` (`components/layout/PageTransition.tsx`, direction from `NavDirection.tsx`, keyframes in `globals.css`); in-app "Retour" uses `backWithTransition`.

## Backend rules
- **The server is the only source of truth** for prices, delivery fees, discounts, totals, order status and handover codes. Client totals are display-only previews, and the server re-reads prices from the DB at placement.
- Validate every input at every boundary (Server Action, Route Handler, proxy) with the zod schemas in `lib/contracts`. Treat `FormData`, params and headers as untrusted. The client sends ids, never ownership or prices.
- **Authorize inside every action and handler** via the DAL (`lib/server/auth/dal.ts`: `requireCustomer`, `requireStaff(permission)`), close to the data. Proxy and hidden UI are not security.
- `import "server-only"` in every `lib/server/**` module. Only `lib/server/env.ts` reads `process.env`. Never put secrets in `NEXT_PUBLIC_*` or client code.
- Passwords are hashed by Better Auth; tokens (guest tracking, reset) are random and stored hashed. Never log secrets or full personal data, and keep personal data out of cache keys and tags.
- Return `ActionResult<T>` (`lib/contracts/result.ts`), shaped DTOs only, never raw rows.
- Rate-limit abuse-prone endpoints (Upstash helpers in `lib/server/security/`).
- Every admin mutation writes the audit log (`lib/server/audit.ts`) and invalidates its cache tags.
- Schema changes only via drizzle-kit (`db:generate` then `db:migrate`), never by hand-editing SQL or the DB. A schema change needs the owner's approval, and migrations are generated one at a time.
- Keep `.env.example` complete and commented.

## Design: La Dentelle principles (from Anthropic's frontend-design skill)
UI agents must invoke `ui-ux-pro-max:ui-ux-pro-max` and read `frontend-design:frontend-design` before designing. This is the distilled, repo-specific version:
- **Decide purpose and tone before code.** Storefront tone is "Modern Maghreb fine dining" (`docs/design/storefront.md`): luminous, hospitable, architectural; no colonial or rustic clichés. Write a short plan (palette roles, type roles, layout sketch, the one memorable element) in `docs/design/<area>.md`, review it against the brief, then build.
- **Typography carries personality.** Plus Jakarta Sans only, using the token scale (`display` … `label-sm`). Headlines are tight and bold, body has generous line height, lines are under ~80 characters. Uppercase tracked labels are reserved for dietary/heritage tags and currency (`docs/design/storefront.md`), not as an eyebrow on every heading.
- **Committed palette, sharp accents.** Emerald `primary`/`primary-container` anchor actions; ochre `secondary` is used sparingly for status and pairings; terracotta `tertiary` only for culinary badges and urgency. Use surfaces in the `surface-*` ladder, never ad-hoc greys.
- **Purposeful motion.** One orchestrated moment beats scattered effects. Motion answers user actions (sheet opens, item added, status advances); no fade-up on every section. Compositor-only, reduced motion respected, view transitions as already built.
- **Deliberate space and backgrounds.** Airy gallery spacing (12/8/4-column grids, `gutter`/`margin` tokens), food photography as the hero, tonal borders and ambient shadows (`shadow-card`, `shadow-float`), circular "dentelle" forms as the brand device.
- **Avoid generic AI defaults:** identical card grids with one radius everywhere, gradient washes, "01/02/03" markers on non-sequences, middle-dot meta strings, `→` appended to CTAs, one accented word per headline.
- **Copy is design.** Write from the diner's side ("Suivre ma commande", not "Tracking"), keep an action's name the same through the whole flow, and make empty states invite an action.
- **Quality floor:** 32 px+ tap targets (44 px for primary actions on touch), visible focus, accessible names, contrast ≥ 4.5:1, no horizontal scroll from 320 px, every state (empty/loading/error/disabled/success).
- Where the skill conflicts with the design system, **`docs/design/storefront.md` wins for the storefront**.

### Admin panel design
The admin is a **tool surface**: clarity, density and speed come before decoration, but it must still feel like La Dentelle. Owner decision: a **brand-tinted dense tool**. Same tokens and Plus Jakarta Sans, compact density, quiet neutral surfaces, emerald/ochre reserved for state and emphasis, no hero imagery. French only. Supported on laptop (back office), landscape kitchen tablet (order board: big targets, readable at arm's length, always-on) and phone (courier screen, owner on the go). Status colours must never be the only signal (pair them with a label or icon). Print tickets are 80 mm. Decisions are recorded in `docs/design/admin.md` and `docs/design/admin-ops.md`.

## Definition of done
1. `corepack pnpm lint`, `corepack pnpm exec tsc --noEmit` and `corepack pnpm build` pass. Report what you actually ran and its result; never claim a check you didn't run.
2. Manual UI checks on touched screens (use `scripts/shot.mjs` at 360/768/1024/1440 px): no horizontal overflow or clipped content at 320–390 px; no console or hydration errors; internal links resolve; every control has an accessible name; images load; tap targets ≥ 32 px on phones; sheets trap focus and close on Escape without popping the keyboard; sign-in returns to the originating page (`?next=`); empty and unknown states offer a way forward; view transitions still run and reduced motion drops the slide.
3. Server checks: unauthenticated and wrong-role calls are rejected inside the action/handler; inputs are validated; cache tags are invalidated after mutations.
4. `.env.example` and the relevant `docs/design/*.md` are up to date.

## Git rules
- Push completed, verified changes to the production branch (`main`). A feature branch alone is not delivery. Never force-push or rewrite history.
- Small Conventional Commits per task (`feat(orders): …`, `fix(auth): …`, `chore(db): …`), with the attribution trailer from the system prompt.
- Agents may run in parallel in the **same working tree**: `git add` only paths you own (never `git add -A`, `git commit -a`, `git stash`, `git reset --hard` or `git checkout -- <others' files>`). If `index.lock` exists, wait and retry.
- Never commit `.env*` files except `.env.example`.

## Demo data
Seed customer: Amine Benali, email `amine.benali@example.dz`, password `dentelle2025`, phone `550 48 92 11`. Seed orders `LD-84920` (en route), `LD-79102`, `LD-74311` (delivered), plus orders in every admin status. Two staff roles: `admin` (everything) and `courier` (own deliveries); dev logins `admin@dev.local` and `livreur@dev.local`.
