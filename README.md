# La Dentelle

Ordering and delivery for La Dentelle, a family restaurant in Béjaïa (pizzas, tacos, burgers, poutines).
Storefront in French and Arabic (RTL), prices in dinars, cash on delivery only, plus a back office at `/admin`
(order board, courier screen, catalogue, content, settings, team, journal).

Next.js 16 (Cache Components), React 19, Tailwind v4, Neon Postgres with Drizzle, Better Auth, Vercel Blob,
Upstash rate limits, Resend emails, MapLibre. Project rules for contributors and agents are in `CLAUDE.md`;
design decisions are in `docs/design/`.

## Run it locally

Node 22 or newer. On the owner's machine the global `pnpm` shim is broken: use `corepack pnpm`.

```bash
corepack pnpm install
cp .env.example .env.local        # then fill it in (every variable is documented in the file)
corepack pnpm db:migrate          # applies db/migrations to DATABASE_URL
corepack pnpm db:seed             # menu, settings, content, owner; demo customer and orders outside production
corepack pnpm dev                 # http://localhost:3000
```

`ALLOW_DEV_STAFF_LOGIN=true` enables the passwordless `admin@dev.local` and `livreur@dev.local` logins in
development only (forced off in production).

Checks: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm build`. There is no automated test suite.
Schema changes: edit `db/schema`, run `corepack pnpm db:generate`, review the SQL, then `db:migrate`.

## Deploy (Vercel)

`vercel-build` runs `drizzle-kit migrate` then `next build`, so the production database is migrated on each deploy.

1. **Neon**: production database; set `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED`. Run `db:seed -- --force`
   once if the menu, settings and content are not loaded yet (it skips demo data in production).
2. **Secrets**: `BETTER_AUTH_SECRET` (32+ characters), `GUEST_TOKEN_SECRET` (32+), `CRON_SECRET` (16+), `OWNER_EMAIL`.
   Leave `ALLOW_DEV_STAFF_LOGIN` unset.
3. **URLs**: `BETTER_AUTH_URL` and `NEXT_PUBLIC_SITE_URL` are the final https domain, without a trailing slash.
4. **Google OAuth** (customers and staff): redirect URI `https://<domain>/api/auth/callback/google`.
   Staff sign in with Google only; the owner is added from `OWNER_EMAIL`, everyone else is invited from `/admin/equipe`.
5. **Upstash Redis**: `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (rate limits; required in production).
6. **Resend**: a verified sending domain, `RESEND_API_KEY`, `EMAIL_FROM`.
7. **Vercel Blob**: a public store, `BLOB_READ_WRITE_TOKEN` (product and hero photos).
8. **MapTiler**: `NEXT_PUBLIC_MAPTILER_KEY`, restricted to the production domain (it ships to the browser).
   Optional `ORS_API_KEY` draws the road route on the tracking map.
9. **Cron**: `vercel.json` calls `/api/cron/purge-positions` daily; Vercel sends `Authorization: Bearer $CRON_SECRET`.
10. After the first deploy, mark a dish "épuisé" in one browser and watch another: if it stays stale for minutes,
    see the cache note in `lib/server/catalogue/README.md`.
