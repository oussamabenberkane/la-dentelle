# Catalogue, content, zones, settings (CATALOGUE agent)

Server-only domain code behind the storefront and the back office. No UI.

| Folder | Role |
|---|---|
| `lib/server/catalogue/` | products, categories, labels: `queries.ts` (cached storefront reads), `admin-queries.ts` (uncached, authorized), `read.ts` (uncached builders), `availability.ts` (**pure**, shared with ORDERS), `action-utils.ts`, `zod-locale.ts` |
| `lib/server/settings/` | `queries.ts` (`getStorefrontSettings`, `getOrderingStatus`), `ordering-status.ts` (**pure**), `admin-queries.ts`, `read.ts` |
| `lib/server/zones/` | `queries.ts` (`getZones`), `admin-queries.ts`, `read.ts`, `normalize.ts` (alias normalisation + Algiers bounds, pure) |
| `lib/server/content/` | `queries.ts` (`getHomeContent`), `admin-queries.ts`, `read.ts` |
| `lib/server/uploads/` | `urls.ts` (allowed image sources, pure), `delete.ts` (orphaned Blob cleanup) |
| `app/actions/admin/{catalogue,content,settings,zones}.ts` | admin Server Actions |
| `app/api/admin/uploads/route.ts` | Vercel Blob client-upload token handler |

## 1. Caching design

### Decision
- Every storefront read is **`'use cache'` + `cacheTag` + an explicit `cacheLife`**. None uses `'use cache: remote'`.
- Request-time data never enters a cached scope: `getOrderingStatus(now)` is **not** cached. It takes the clock as an argument and reads only the cached settings.
- Admin reads (`admin-queries.ts`) are never cached: they must show a just-saved edit and include hidden/archived rows.
- Tag names come only from `lib/contracts/cache-tags.ts`; `invalidate()` is typed with `CacheTag`.

| Read | Tags | cacheLife (`stale` / `revalidate` / `expire`) |
|---|---|---|
| `getCatalogue()` | `catalogue` | 60 s / min(15 min, time to Algiers midnight) / ≥ 1 h |
| `getProductBySlug(slug)` | `product:<slug>` | same as above; an unknown/hidden/archived slug: 30 s / 60 s / 10 min |
| `getProductSlugs()` | `catalogue` | 5 min / 15 min / 1 day |
| `getStorefrontSettings()` | `settings` | 60 s / 1 h / 1 day |
| `getZones()` | `zones` | 5 min / 1 h / 1 day |
| `getHomeContent()` | `content:home` **and** `catalogue` (a hidden/archived pick is filtered out, so a product edit must refresh it) | 5 min / 1 h / 1 day |

Why these numbers:
- `expire` is never under 5 min and `stale` is never under 30 s, otherwise the entry becomes a *dynamic hole* and leaves the static shell (`cacheLife` docs, "Prerendering behavior"). The build output confirmed the pages stay static (`○`, revalidate 15 m, expire 1 h).
- Availability depends on the Algiers day, so the catalogue lifetime is capped at the time left until the next Algiers midnight (computed inside the cached function with `Date.now()`, which is allowed in a cache scope). "Épuisé aujourd'hui" therefore reads available again right after midnight without a job. A request arriving just after midnight may still get the previous HTML once (stale-while-revalidate).
- Popularity (units sold in 30 days) is **not** tagged: orders do not invalidate the catalogue. It refreshes with the 15-minute cap.
- `stale: 60` for availability-bearing reads so a browser never trusts an "available" for more than a minute. Order placement re-checks on the server anyway.

### `'use cache'` vs `'use cache: remote'` (trade-off for the owner, see ORCHESTRATION §9)
Next's docs: the default in-memory handler does not persist across serverless instances for entries computed **at request time**; values computed during prerender are reused. All storefront reads are meant to sit in the static shell / ISR cache, so they are covered by the platform's shared page cache and its tag invalidation. `'use cache: remote'` adds a network round trip and a platform fee, and the data is tiny (19 products), so it was not used.
Residual risk: an entry computed at request time on one warm Vercel instance is not necessarily invalidated by an action running on another instance; the staleness is bounded by `revalidate` (≤ 15 min, then stale-while-revalidate). **This could not be tested here (no Vercel).** After the first deploy, toggle a product "épuisé" from one browser and watch it from another. If it stays stale for minutes, switch `getCatalogue`, `readProduct`, `getStorefrontSettings` and `getZones` to `'use cache: remote'` (change the directive string, nothing else).

### `generateStaticParams` on `/menu/[slug]`
- `getProductSlugs()` is meant for `generateStaticParams`. At build it runs against the database, so `DATABASE_URL` must be set for `next build` once a page uses it. Prerender only a few slugs if you want a faster build; the rest are built on demand.
- A product created **after** the build is an unlisted param: with `partialPrefetching` the first visit streams the App Shell, Next renders the page and stores it (ISR). The page must `await params` **inside `<Suspense>`** and call `notFound()` when `getProductBySlug` returns `null`.
- Creating/editing/hiding/archiving a product calls `updateTag("product:<slug>")` (plus `catalogue`), which refreshes the stored page, including a previously cached 404. Tested on a production build (section 4).
- A product slug is checked against `^[a-z0-9]+(-[a-z0-9]+)*$` (≤ 80) before the cache, so garbage URLs cannot create cache entries.
- A slug rename invalidates both the old and the new tag. Popularity is grouped by slug in `order_lines`, so a rename restarts the 30-day count.

### Request-time ordering state
```tsx
// component under <Suspense>
await connection();
const status = await getOrderingStatus(Date.now()); // { state: "open"|"closed"|"paused", message, closesAt, nextOpeningAt }
```
`computeOrderingStatus(settings, nowMs)` / `isOrderingOpen(...)` in `settings/ordering-status.ts` are pure, for ORDERS to apply the same rule to the settings rows it reads fresh.

## 2. Invalidation matrix (`updateTag` in every action)

| Action | Tags |
|---|---|
| `upsertProduct`, `archiveProduct`, `restoreProduct`, `setProductAvailability` | `catalogue`, `product:<slug>` (+ the old slug on rename) |
| `reorderProducts`, `upsertCategory`, `deleteCategory`, `reorderCategories`, `upsertLabel` | `catalogue` |
| `deleteLabel` | `catalogue` + `product:<slug>` of every product that carried it |
| `saveHeroSlides`, `saveRibbon`, `saveHomeSections` | `content:home` |
| `saveRestaurantInfo`, `saveOpeningHours`, `addClosure`, `removeClosure`, `setOrderingPaused`, `saveDeliverySettings` | `settings` |
| `upsertZone`, `deleteZone`, `reorderZones` | `zones` |
A rejected action (auth, validation, conflict) invalidates nothing.

## 3. Availability (shared with ORDERS)

`availability.ts` is the single implementation. ORDERS imports it read-only: `isPurchasable(product, nowAlgiersDate)`.

| stored `availability` | `sold_out_on` | effective now |
|---|---|---|
| `available` | ignored | available |
| `hidden` | ignored | hidden (not on the menu, **not purchasable**) |
| `sold_out_today` | = today (Algiers) | sold out |
| `sold_out_today` | in the future, or null | sold out (fail closed: the action always writes today's date) |
| `sold_out_today` | before today | **available** (automatic reset) |

- "Today" is the Algiers calendar day (UTC+1, no DST), `YYYY-MM-DD`. `nowAlgiersDate` may be that key or an instant (`Date.now()`), and an archived product (`archivedAt` set) is never purchasable.
- `setProductAvailability` writes `sold_out_on = today` for `sold_out_today`, and clears it otherwise. The kitchen (`catalogue:availability`) can switch available ↔ épuisé; **hiding or un-hiding needs `catalogue:write`** (§3.3 describes the kitchen permission as épuisé/disponible).
- Popularity = `popularity_baseline` + units in `order_lines` over the last 30 days, for orders that are neither `annulee` nor `refusee` (pending orders count).

## 4. What was verified (and how)

Run, not assumed:
1. **PGlite harness** (the real modules, in-process Postgres, real Better Auth sessions for manager/kitchen/courier, `next/*` stubbed): 176/176 checks. Covers the seed counts (19 products, 5 categories, 6 labels, 5 zones, 3 slides, 3 sections), hidden/archived exclusion, availability reset with injected dates (including 23:59:59 → 00:00:00 Algiers), every mutation against signed-out / courier / kitchen, zod French field errors, tags per action, audit rows, conflicts, soft zone delete, alias rules, ordering status with an injected clock, upload token route (401/403/400/200, restricted token payload).
2. **Production build** (`next build` + `next start -p 3200`, in an isolated git worktree because ORDERS' unfinished files break `tsc` in the shared tree; in-memory PGlite as `getDb()`, hand-signed staff cookie, scratch pages that consume the reads, real Server Action POSTs): 52/52 checks. After each mutation the storefront reads reflect the change on the next request:

| Mutation | Static list page | Prerendered product page | Unlisted (ISR) product page |
|---|---|---|---|
| product edit | 1st request | 1st or 2nd request | 1st request |
| availability (kitchen) | 1st request | 2nd request (see below) | n/a |
| zone fee, threshold, hero, ribbon, home sections, pause (kitchen) | 1st request | n/a | n/a |
| product created after the build | n/a | n/a | 1st request (also when a 404 was cached before) |
| hide / archive | 1st request (list) | n/a | 404 from the 2nd request (the first streams the App Shell with 200) |
`/scratch/status` (request-time) showed the paused state and the kitchen's message on the very next request. Unlisted slugs show the App Shell on their very first visit.

Not verified (be aware):
- Anything on **Neon** (WebSocket Pool + `db.transaction`, `for update`) and on **Vercel** (shared page cache, tag propagation, `use cache: remote`). Same blocker as FOUNDATION/AUTH (no `DATABASE_URL`).
- A real Blob upload and `del` (no token): only the token route and the pure URL rules were exercised.
- An Algiers-midnight rollover on a running server (rollover is verified on the pure rules and on the builders with injected dates).

## 5. Known behaviours (documented, not fixed)
- **Stale-once on one prerendered page.** On a production build, the first request after an edit of `/…/p/matlouh-agneau-confit` (the first prerendered slug) returned the previous HTML (`no-store`) and the next request was fresh; the two other prerendered slugs refreshed on the first request. Reproducible, not caused by a timing race, not related to when `cacheLife` is called (tested). Cause not found; data reads themselves are always fresh. Re-check on a Vercel preview.
- **Race window.** A mutation landing within ~100 ms of the render that regenerates a page can leave that page's stored entry on the old data until its `revalidate` (≤ 15 min) or the next edit of the same tag. Reproduced by firing actions back-to-back; a human admin does not.
- Hidden/archived/unknown slug: the first request streams the App Shell (status 200) before the cached 404 takes over.
- Orphaned Blob files: only replaced/removed images are deleted (after commit, via `after()`, and never if another product/slide still uses them). A photo uploaded but never saved in a form stays in Blob (no cleanup job).

## 6. Notes for the UIs

**STOREFRONT_UI**
- Call the reads from server components and pass DTOs as props: `const catalogue = await getCatalogue(); <MenuView catalogue={catalogue} />`. DTOs are plain objects (no dates, optional fields omitted).
- `getHomeContent()` returns slugs only; look the products up in `getCatalogue()` (a sold-out pick is still listed, with `availability: "sold_out_today"`).
- Tones (`Tone`) are palette names; map them to token classes in the UI. Ratings/reviews do not exist.
- Zones: `aliases` are already normalised (lowercase, no accents, letters and spaces), i.e. what `DeliveryEstimator`'s `norm` produces.
- Never call `getOrderingStatus` or anything time-dependent outside `<Suspense>` after `connection()`.

**ADMIN_UI**
- Admin reads throw `AuthError` (`isAuthError`) for signed-out/wrong role; catch it and redirect. Actions return `ActionResult` (`VALIDATION` carries French `fieldErrors`; array fields use `images.0`, hero/section lists use `0.title`, `1.productSlugs`).
- Reorder actions take the array of ids (an `{ ids }` object also works). Send the **full** list in the new order.
- `deleteCategory` is refused while any product (archived included) uses it. `deleteZone` returns `mode: "deactivated"` when orders reference the zone. `archiveProduct`/`restoreProduct` (restore is an addition to §3.5).
- Image sources accepted by the actions: `/images/...` or a public Blob URL (`https://<store>.public.blob.vercel-storage.com/...`).

**Uploads (client upload to Vercel Blob)**
```ts
import { upload } from "@vercel/blob/client";
const blob = await upload(`products/${file.name}`, file, { access: "public", handleUploadUrl: "/api/admin/uploads" });
// then save blob.url in `images` (upsertProduct) or `image` (saveHeroSlides)
```
- Folders: `products/` (needs `catalogue:write`) and `hero/` (needs `content:write`). Name: `[a-z0-9._-]` with a `.jpg/.jpeg/.png/.webp/.avif` extension (lowercase the name client-side). Types: jpeg, png, webp, avif. Max **6 MB**. A random suffix is always added.
- Errors: 401/403 (`{ error }` in French), 400 for a refused name, 503 when no Blob token is configured.
- Dev: with no `BLOB_READ_WRITE_TOKEN` the route answers 503; keep using `/images/...` paths.
