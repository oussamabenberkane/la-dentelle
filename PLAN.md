# PLAN — storefront live walkthrough, TODOs, fixes, UI cleanup

Constraints: no commits/pushes. Pause before any change to payments, authentication or stored customer data. The project has no automated test suite (owner decision 2026-11-24), so "verify" = lint + tsc + build + Playwright walkthrough.

## 1. Plan (this file)
Written before any code change.

## 2. Run the app live
- Needs a Postgres `DATABASE_URL` (no `.env.local` in this checkout). First look for an existing one (env vars, other local folders). If none exists: blocker, report it and what I need (a Neon dev URL, or approval to use a throwaway local DB).
- Start `corepack pnpm dev` (port 3000 per `.env.example`; scripts accept `BASE=`).
- Playwright script in the scratchpad (not in the repo) walks: `/`, `/menu` (filters, search, sort), `/menu/[slug]`, add to cart, `/panier`, `/commande` up to (not including) placing the order, at desktop and mobile widths.
- Capture screenshots per step, console errors, failed requests, broken internal links, slow loads, confusing/unfinished UI.

## 3. TODO.md
Merge findings with `TODO`/`FIXME` comments, open change requests in `ORCHESTRATION.md` §8, and unfinished code. One line each, priority high/medium/low, status.

## 4. Implement
Top-down. After each task re-run the affected Playwright flow and check the console, then tick it in TODO.md. Payments/auth/stored-customer-data changes (including CR-1/7/8 style items) are described and left for approval.

## 5. UI cleanup
Targeted fixes only (spacing/typography tokens, redundant toasts, labels, feedback, fewest clicks from product to checkout), keeping the brand. Tokens only, French copy, existing components.

## 6. Verify and report
`lint`, `tsc --noEmit`, `build`, re-run the walkthrough; before/after screenshots; final report listing what changed, what was left and why.
