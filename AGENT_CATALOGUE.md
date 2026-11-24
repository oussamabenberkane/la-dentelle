# AGENT_CATALOGUE — catalogue, content, zones, settings (wave 3, parallel with ORDERS)

## 1. Role and mission
You make the catalogue and everything the owner edits about the storefront DB-backed and cache-correct: products, categories, labels, availability, photos (Vercel Blob), delivery zones, the free-delivery threshold, opening hours, closures and the pause switch, restaurant info, hero slides, the promo ribbon, and home-section picks. You provide cached, tagged **reads** for the storefront and admin, and **Server Actions** for admin mutations that authorize through AUTH's DAL, validate with FOUNDATION's zod schemas, write the audit log and invalidate exactly the right cache tags. You build **no UI**.

## 2. Read first
- `CLAUDE.md`, `AGENTS.md`, `ORCHESTRATION.md` (§2, §3.4 cache tags, §3.5 CATALOGUE rows, §4, notes of FOUNDATION and AUTH in §7).
- `db/schema/{catalogue,delivery,settings,content}.ts`, `lib/contracts/{catalogue,settings,content,cache-tags,opening-hours,result,permissions}.ts`, `lib/server/auth/dal.ts`, `lib/server/audit.ts`, `lib/server/security/ratelimit.ts`, `db/seed/**`.
- How the storefront consumes today's data (to shape the DTOs it will need): `lib/data/products.ts`, `lib/data/catalog.ts`, `lib/catalogue.ts` (`filterProducts`, sort by popularity), `app/(shop)/menu/[slug]/page.tsx` (`generateStaticParams`, related/suggested products), `app/(shop)/page.tsx` (`SECTIONS`, ribbon), `components/home/HeroCarousel.tsx`, `components/home/DeliveryEstimator.tsx`.
- Next docs: `01-app/01-getting-started/{08-caching,09-revalidating}.md`, `02-guides/how-revalidation-works.md`, `02-guides/incremental-static-regeneration-cache-components.md`, `02-guides/instant-navigation.md`, `02-guides/deploying-to-platforms.md`, `03-api-reference/01-directives/{use-cache,use-cache-remote}.md`, `03-api-reference/04-functions/{cacheTag,cacheLife,updateTag,revalidateTag,revalidatePath}.md`, `03-api-reference/05-config/01-next-config-js/{cacheLife,cacheHandlers}.md`, `03-api-reference/03-file-conventions/route.md`.
- Current external docs: Vercel Blob (client uploads with `handleUpload`, delete, limits), Drizzle query API.

## 3. Scope
**Owns:** `lib/server/catalogue/**`, `lib/server/settings/**`, `lib/server/content/**`, `lib/server/zones/**`, `lib/server/uploads/**`, `app/actions/admin/{catalogue,content,settings,zones}.ts`, `app/api/admin/uploads/**`.
**Must not touch:** `lib/server/orders/**`, `promos/**`, `tracking/**`, `reports/**`, `hooks/**` and `app/actions/{orders,admin/orders,admin/promos}.ts` (ORDERS is working **in parallel in the same tree**), schema/contracts (request changes in §8), any UI file, `lib/data/**`, `next.config.ts`, `package.json`.

## 4. Contracts
- **Consumes:** schema + DTOs + zod + cache tags (FOUNDATION); `requireStaff`, `writeAudit`, `limit` (AUTH).
- **Provides:** §3.5 CATALOGUE rows. Admin and storefront UIs (wave 4) call only these. ORDERS does **not** call your cached reads for pricing: it reads `products`, `delivery_zones` and `settings` tables fresh inside its transaction. So make sure availability and `sold_out_on` semantics are documented in `lib/server/catalogue/README.md`, so both of you compute "available now" identically (pure helper in your folder that ORDERS may import read-only: `lib/server/catalogue/availability.ts` → `isPurchasable(product, nowAlgiersDate)`).

## 5. Tasks
1. **Caching design first.** Read the caching docs above and decide, in `lib/server/catalogue/README.md`: which reads are `'use cache'` with which `cacheLife` profile and tags (§3.4); whether `'use cache: remote'` is needed on Vercel for cross-instance consistency (the docs say in-memory `use cache` does not persist across serverless instances); how `generateStaticParams` on `/menu/[slug]` interacts with DB reads at build time and with products created after the build; and how request-time data (ordering open/closed now) stays out of cached scopes. Record the decision in §9 if it's a trade-off the owner should know.
2. **Catalogue reads** `lib/server/catalogue/queries.ts`: `getCatalogue()`, `getProductBySlug(slug)`, `getProductSlugs()` returning `lib/contracts` DTOs (no rating/reviews; `popularity` = units sold in the last 30 days from `order_lines` of non-cancelled orders + `popularity_baseline`; `availability` resolved so `sold_out_today` from a previous Algiers day reads as `available`; `hidden` and archived products excluded). Tags: `catalogue`, `product:<slug>`. Admin variants in `admin-queries.ts` (incl. hidden/archived), guarded by `requireStaff("catalogue:write")` or `catalogue:availability`.
3. **Settings, zones, content reads** per §3.5. `getOrderingStatus(now)` is request-time (not cached) and uses `isOpenAt`/`nextOpening` from `lib/contracts/opening-hours.ts` with the cached settings.
4. **Admin actions** (each: `requireStaff(perm)` → zod parse → DB write (transaction where multi-row) → `writeAudit` → `updateTag` for every affected tag → `ActionResult`):
   - `catalogue.ts`: `upsertProduct` (slug uniqueness, kebab-case; price integer DA > 0; images array of local `/images/...` or Blob URLs only), `archiveProduct`, `setProductAvailability` (`catalogue:availability`, which the kitchen may call; sets `sold_out_on` to today's Algiers date for `sold_out_today`), `reorderProducts`, `upsertCategory` / `deleteCategory` (refuse while products reference it) / `reorderCategories`, `upsertLabel` / `deleteLabel` (tone from the enum; detaches from products).
   - `content.ts`: `saveHeroSlides`, `saveRibbon`, `saveHomeSections` (product picks must exist and not be archived).
   - `settings.ts`: `saveRestaurantInfo`, `saveOpeningHours` (validated ranges, Algiers time), `addClosure`/`removeClosure`, `setOrderingPaused` (`settings:write` **or** `orders:accept`, so the kitchen can pause from the board), `saveDeliverySettings`.
   - `zones.ts`: `upsertZone` (fee ≥ 0, eta_min ≤ eta_max, lat/lng inside Algiers bounds sanity check, aliases normalised like `DeliveryEstimator`'s `norm`), `deleteZone` (soft: `active=false` if referenced by orders), `reorderZones`.
5. **Uploads:** `app/api/admin/uploads/route.ts` with Vercel Blob client uploads (so files bypass the 1 MB Server Action body limit): authorize with `requireStaff("catalogue:write")` (or `content:write` for hero images) inside the token callback, restrict content types (jpeg/png/webp/avif) and max size, path prefix `products/` or `hero/`, random suffix. `lib/server/uploads/delete.ts` removes orphaned Blob files when an image is replaced (only Blob URLs; never local `/images/...`).
6. **Cache verification:** after each mutation type, confirm in a production build (`corepack pnpm build && corepack pnpm start -p 3200`) that the storefront read reflects the change on the next request (call your actions from a scratch script with a staff session, or temporarily from a dev route that you delete before committing). Document the result per tag in the README.
7. Checks and status row.

## 6. Acceptance criteria
- `corepack pnpm lint`, `corepack pnpm exec tsc --noEmit`, `corepack pnpm build` pass (follow the **build lock** in ORCHESTRATION §5.3, since ORDERS runs in parallel).
- Every §3.5 CATALOGUE row exists with the documented signature; each mutation rejects a signed-out caller and a wrong role (e.g. courier) inside the action; inputs failing zod return `VALIDATION` with French `fieldErrors`.
- Reads return the 19 seeded products, 5 categories, 6 labels, 5 zones, 3 hero slides, 3 home sections; hidden products never appear in storefront reads; "épuisé aujourd'hui" resets on the next Algiers day (verify with an injected date).
- Cache invalidation verified on a production build for: product edit, availability toggle, zone fee change, threshold change, hero/ribbon/home-section edits, pause switch.
- Report only what you actually ran.

## 7. Rules
- Read the Next 16 caching docs before writing any cached function; verify Vercel Blob and Drizzle APIs against current docs and installed types.
- Never put personal data or secrets in cache keys or tags.
- Product decisions you can't derive (e.g. whether managers may delete categories) → ask the owner with the question tool; record in §9.
- No UI, no order/promo logic, no scope creep. Same-tree parallel rules (ORCHESTRATION §5.3).

## 8. Handoff
Set CATALOGUE to `done` in §7 with: checks run and results, the caching decision summary (profiles, tags, `use cache` vs `use cache: remote`, `generateStaticParams` behaviour for new products), DTO notes for STOREFRONT_UI (how to get catalogue data into client components, e.g. passing `CatalogueDTO` from a server component), Blob upload flow notes for ADMIN_UI (endpoint, accepted types/sizes, how the client calls it), and any §3.5 signature changes.
