import { defineConfig, devices } from "@playwright/test";
import { loadTestEnv } from "./e2e/support/env";

/**
 * Storefront e2e suite (owner decision 2026-11-29, see TEST_PLAN.md Part B and docs/qa/E2E.md).
 * Runs ONLY against the test Neon branch described in `.env.test.local` (guarded in e2e/support/env.ts).
 *
 *   corepack pnpm e2e         assertions (blocking), production build via `next start`
 *   corepack pnpm e2e:audit   findings reports (never fail the run), writes docs/qa/E2E_REPORT.md inputs
 *   corepack pnpm e2e:ui      headed debugging
 *   E2E_DEV=1 …               use `next dev` instead (needed for the dev staff login, see docs/qa/E2E.md)
 */
const env = loadTestEnv();
Object.assign(process.env, env.vars);

const dev = process.env.E2E_DEV === "1";
const server = dev
  ? `corepack pnpm exec next dev -p ${env.port}`
  : `corepack pnpm exec next build && corepack pnpm exec next start -p ${env.port}`;

export default defineConfig({
  testDir: "./e2e",
  testMatch: ["flows/**/*.spec.ts", "wiring/**/*.spec.ts", "audit/**/*.spec.ts", "support/**/*.selfcheck.spec.ts"],
  outputDir: "./e2e/.output",
  globalSetup: "./e2e/support/global-setup.ts",
  // Read-only specs run in parallel; order-lifecycle specs share DB state and are serial (`test.describe.configure({ mode: "serial" })`).
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  // No silent retries: a flaky test is quarantined with a reason, never retried.
  retries: 0,
  forbidOnly: true,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { outputFolder: "e2e/.report", open: "never" }]],
  use: {
    baseURL: env.baseURL,
    locale: "fr-DZ",
    timezoneId: "Africa/Algiers",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: server,
    url: env.baseURL,
    reuseExistingServer: process.env.E2E_REUSE === "1",
    timeout: 600_000,
    env: env.vars,
    stdout: "pipe",
    stderr: "pipe",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } , testIgnore: ["audit/**"] },
    { name: "tablet", use: { viewport: { width: 768, height: 1024 } } , testIgnore: ["audit/**", "wiring/**"] },
    { name: "mobile", use: { ...devices["Pixel 7"] } , testIgnore: ["audit/**", "wiring/**"] },
    { name: "mobile-small", use: { ...devices["Pixel 7"], viewport: { width: 320, height: 640 } } , testIgnore: ["audit/**", "wiring/**"] },
    // Audit specs report findings and never fail; they run on desktop and on a phone.
    { name: "audit", testMatch: ["audit/**/*.spec.ts"], use: { viewport: { width: 1440, height: 900 } } },
    { name: "audit-mobile", testMatch: ["audit/**/*.spec.ts"], use: { ...devices["Pixel 7"] } },
  ],
});
