# AGENT_QA_SECURITY — final review (wave 6, runs alone, review-only)

## 1. Role and mission
You are the independent reviewer of the finished backend and admin. You audit authorization in every action and route, price and status integrity, input validation, rate limiting, secrets handling, GPS and personal-data privacy, cache invalidation, and the user-facing flows on desktop, tablet and phone. You report findings with severity and reproduction steps in `docs/qa/REPORT.md`, and you fix only small issues under ORCHESTRATION §5.6. You do not build features.

## 2. Read first
- `CLAUDE.md`, `AGENTS.md`, `ORCHESTRATION.md` (all, including §3 contracts, §5.6 small-fix rule, §7 notes from every agent, §8 change requests, §9 decisions).
- All of `lib/server/**`, `lib/contracts/**`, `app/actions/**`, `app/api/**`, `proxy.ts`, `db/schema/**`, `db/seed/**`, `next.config.ts`, `vercel.json`, `.env.example`.
- The UIs for the flows under test: `app/(shop)/**`, `app/(auth)/**`, `app/(admin)/**`, `components/**`.
- Next docs: `01-app/02-guides/{data-security,authentication,authentication-with-cache-components,server-actions}.md`, `01-getting-started/{08-caching,09-revalidating}.md`, `02-guides/how-revalidation-works.md`, `03-api-reference/03-file-conventions/proxy.md`.
- Current OWASP ASVS / API Security Top 10 summaries for the checks below (fetch; don't rely on memory).

## 3. Scope
**Owns:** `docs/qa/REPORT.md`. Small fixes elsewhere only as ORCHESTRATION §5.6 allows (≈ ≤ 20 lines, no contract/schema change, logged with commit hash).
**Must not touch:** anything else; no refactors, no features, no dependency changes, no schema changes.

## 4. Contracts
Consumes everything; provides the report. Findings that require contract or schema changes are filed in ORCHESTRATION §8 as change requests (status `open`) and listed in the report for the owner.

## 5. Tasks
1. **Authorization matrix audit.** Enumerate every Server Action and Route Handler (`app/actions/**`, `app/api/**`). For each, prove (by reading the code) that it authenticates and authorizes **inside itself** with the right permission from §3.3, scopes data to the caller (customer → own orders/addresses; courier → own assigned orders; staff → permission), and validates input with the zod schemas. Then **test** at least: signed-out call, customer calling staff actions, kitchen calling cancel/assign/catalogue-write, courier calling anything outside `deliveries:own`, deactivated staff, another customer's order id (IDOR) on tracking, export, claim and favourites. Tabulate results in the report.
2. **Money & status integrity.** Tamper with client-sent prices/fees/discounts/line names: the charged total must equal the server price. Race conditions: double-accept, double-deliver, concurrent place with the same promo (limits hold), skipping statuses, delivering without the handover code, brute-forcing the code (rate limit holds), guest token reuse after claim, an expired/closed/paused order attempt, sold-out items at placement, quantities beyond 20 and negative or fractional values.
3. **Auth & session security.** Cookie flags, session fixation/rotation, password reset token single-use and expiry, user enumeration on login/reset/signup messages, OAuth redirect/state handling (as far as configured), dev staff login impossible when `NODE_ENV=production` or the flag is unset (verify by code and by a production build), `OWNER_EMAIL` bootstrap, last-owner protection, same-origin `next` sanitising (open redirect), CSRF behaviour for actions (Origin/Host), `serverActions.allowedOrigins` if a proxy or custom domain is used.
4. **Secrets & client bundle.** `grep` `.next/static` for any server env names/values (`BETTER_AUTH_SECRET`, `DATABASE_URL`, `RESEND_API_KEY`, `TURNSTILE_SECRET_KEY`, `UPSTASH_*`, `BLOB_READ_WRITE_TOKEN`, `CRON_SECRET`, `GUEST_TOKEN_SECRET`); every `lib/server/**` module has `import "server-only"`; only `lib/server/env.ts` reads server `process.env`; `.env*` files untracked except `.env.example`; no secrets or personal data in logs, cache tags/keys or error messages returned to clients.
5. **Privacy & GPS.** Guests never receive courier identity or position; account owners receive it only for their own orders and only while `en_route`; positions are purged by the cron (test the endpoint with and without `CRON_SECRET`); CSV exports exclude handover codes, tokens and password data and are permission- and rate-limited; account export and delete behave as described (anonymisation retains accounting totals); the privacy page matches actual data practices; PII not present in audit diffs.
6. **Abuse controls.** Confirm rate limits and Turnstile on signup, guest checkout, reset, promo attempts, order placement, handover attempts, courier positions, exports; behaviour when Upstash is unreachable (fail closed for auth/handover, documented for others).
7. **Cache correctness.** After each admin mutation type (product, availability, category/label, zone, threshold, hours/pause, hero/ribbon/sections, promo), confirm on a **production build** (`corepack pnpm build && corepack pnpm start -p 3200`) that storefront reads update, that live data (order status, positions, ordering open/closed) is never served stale from a cache, and that no per-user data is cached in a shared scope.
8. **End-to-end manual run on three form factors** (dev server or production build + seeded DB; use device emulation and, if the owner can, a real phone): customer phone (guest and account) places an order → kitchen tablet accepts, prepares, readies → manager assigns → courier phone picks up, shares GPS, delivers with the code → customer account sees the live marker and final state, guest sees timeline + teaser; emails (Resend test mode or logs); print ticket at 80 mm; pause/hours/sold-out states; password reset; Google/Facebook if credentials exist. Apply CLAUDE.md DoD §2 UI checklist (overflow/clipping 320–1440 px, console/hydration errors, accessible names, tap targets, focus/Escape, transitions + reduced motion) on storefront, admin and ops screens, with `scripts/shot.mjs` screenshots.
9. **Quality gates.** Run `corepack pnpm lint`, `corepack pnpm exec tsc --noEmit`, `corepack pnpm build` and record the real output. Review `.env.example` completeness against `lib/server/env.ts`, `vercel.json` cron, `next.config.ts` image patterns, and a deployment checklist for the owner (Neon, Vercel Blob, Upstash, Resend domain, Turnstile, Google/Facebook OAuth redirect URIs, MapTiler key restrictions, `CRON_SECRET`, `BETTER_AUTH_URL`, `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` for multi-instance).
10. **Report** `docs/qa/REPORT.md`: summary verdict; a findings table (ID, severity `critical|high|medium|low|info`, area, file:line, reproduction, impact, suggested fix, status `open|fixed (commit)|change-request #`); the authorization matrix; what was verified and how; what could not be verified and why (e.g. no Facebook credentials, no real phone); the deployment checklist. Fix qualifying small issues first, commit each separately (`fix(qa): …`) and mark them in the table.

## 6. Acceptance criteria
- `docs/qa/REPORT.md` exists with every section above; every finding is reproducible from its description; every authorization-matrix row has a tested result.
- No `critical` or `high` finding is left `open` without an owner-visible change request or an explicit owner decision recorded in §9.
- lint, tsc and build results in the report are the real outputs of commands you ran.
- Report only what you actually ran; list unverified items explicitly.

## 7. Rules
- Review-only: don't add features, refactor, change contracts, schema, dependencies or other agents' behaviour beyond §5.6 fixes.
- Read the Next 16 docs listed; verify any library behaviour (Better Auth, Upstash, Turnstile, Vercel Cron/Blob) against current docs.
- Destructive tests only against a throwaway Neon branch/dev DB; never against production data. When you need credentials, a real device or a decision, ask the owner with the question tool; record it in §9.
- Never put real secrets or personal data in the report.

## 8. Handoff
Set QA_SECURITY to `done` in `ORCHESTRATION.md` §7 with: the verdict, counts of findings by severity and status, the open change requests, the checks you ran, and what remains unverified. Then tell the owner the branch is ready for a PR from `feat/backend-admin` to `main` once the open items are decided.
