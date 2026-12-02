/** Shared helpers for the flows specs (not a spec file: the config only matches *.spec.ts). */
import type { Page } from "@playwright/test";
import { asCustomer, type Issues } from "../support/fixtures";
import type { Browser, BrowserContext } from "@playwright/test";
import { Pool } from "@neondatabase/serverless";
import { loadTestEnv } from "../support/env";

export const VIEWPORTS = [320, 360, 390, 768, 1024, 1280, 1440] as const;

/** Storefront routes reachable by a signed-out visitor. */
export const ROUTES = ["/", "/menu", "/menu/rechta-imperiale", "/panier", "/commande", "/favoris", "/connexion", "/suivi", "/confidentialite"] as const;

/** Waits until the page is hydrated enough to measure (network quiet, fonts ready). */
export async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("load");
  await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => undefined);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

/** Scrolls the whole page once so lazy images start loading. */
export async function scrollThrough(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const step = Math.max(300, window.innerHeight - 100);
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo(0, 0);
  });
}

export async function withPool<T>(fn: (q: (sql: string, params?: unknown[]) => Promise<void>) => Promise<T>): Promise<T> {
  const { vars } = loadTestEnv();
  const pool = new Pool({ connectionString: vars.DATABASE_URL_UNPOOLED || vars.DATABASE_URL, max: 1 });
  try {
    return await fn(async (sql, params) => {
      await pool.query(sql, params);
    });
  } finally {
    await pool.end();
  }
}

/** Runs `body` while holding the e2e lock is the caller's job (shell). This only brackets DB state. */
export async function acquireText(page: Page): Promise<string> {
  return page.evaluate(() => document.body.innerText);
}

/** Text that must never reach a diner. */
export const FORBIDDEN_COPY = /\b(undefined|null|NaN|lorem|ipsum|TODO|FIXME)\b|\[object Object\]/i;

/** TODO.md #19 (dev-only image preload warnings) and the dev-only motion.dev reduced-motion notice. Not what these specs test.
 * Original note: dev-only "image preloaded but not used" warnings on /menu. Known, tracked, not what these specs test. */
export function dropKnownTodo19(issues: Issues): void {
  issues.console = issues.console.filter((m) => !/preloaded using link preload but not used|was detected as the Largest Contentful Paint|Reduced Motion enabled on your device/.test(m));
}

/**
 * Guest checkout through the real UI, using visible elements only (the desktop and mobile summaries are separate trees,
 * so `.first()` on the shared helper can hit a hidden one). Returns the order id.
 */
export async function fillAndSubmitGuest(page: Page, guest: { fullName: string; phone: string; street: string; building: string }): Promise<string> {
  await page.getByLabel(/Nom et Prénom/).fill(guest.fullName);
  await page.getByLabel(/Numéro de mobile/).fill(guest.phone);
  await page.getByLabel("Commune").selectOption({ label: "Hydra / Sidi Yahia" });
  await page.getByLabel(/Rue \/ Voie/).fill(guest.street);
  await page.getByLabel(/Bâtiment/).fill(guest.building);
  await page.getByText(/Total net à régler/).filter({ visible: true }).first().waitFor({ timeout: 20_000 });
  const confirm = page.getByRole("button", { name: /Confirmer la commande/ }).filter({ visible: true }).first();
  await confirm.waitFor();
  await page.waitForFunction(() => !Array.from(document.querySelectorAll("button")).some((b) => /Confirmer la commande/.test(b.textContent ?? "") && b.disabled && b.offsetParent !== null), undefined, { timeout: 20_000 });
  await awaitCaptcha(page);
  await confirm.click();
  try {
    await page.waitForURL(/commande\/confirmation\?id=/, { timeout: 30_000 });
  } catch (e) {
    const shown = await page.locator("[role=alert], [role=status], [id*=error], p.text-error").allInnerTexts();
    throw new Error(`order was not placed; still on ${page.url()}; messages: ${shown.join(" | ").slice(0, 400)}; ${String(e).slice(0, 80)}`);
  }
  return new URL(page.url()).searchParams.get("id") ?? "";
}

/** The Turnstile test key answers within a few seconds; submitting earlier shows "Vérification anti-robot en cours". */
export async function awaitCaptcha(page: Page): Promise<void> {
  await page
    .waitForFunction(() => Array.from(document.querySelectorAll<HTMLInputElement>('[name="cf-turnstile-response"]')).some((i) => i.value.length > 0), undefined, { timeout: 20_000 })
    .catch(() => undefined);
}

/** asCustomer with a patient retry: sign-in is limited to 10 per minute per IP and other agents share the IP. */
export async function signedInContext(browser: Browser): Promise<BrowserContext> {
  let last: unknown;
  for (let i = 0; i < 5; i++) {
    try {
      return await asCustomer(browser);
    } catch (e) {
      last = e;
      if (!/429/.test(String(e))) throw e;
      await new Promise((r) => setTimeout(r, 15_000));
    }
  }
  throw last;
}

/** Signed-in context that uses the current project's viewport and touch settings (asCustomer creates a default desktop context). */
export async function signedInContextLike(
  browser: Browser,
  device: { viewport: { width: number; height: number } | null; isMobile: boolean; hasTouch: boolean },
): Promise<BrowserContext> {
  const seed = await signedInContext(browser);
  const storageState = await seed.storageState();
  await seed.close();
  return browser.newContext({ storageState, viewport: device.viewport, isMobile: device.isMobile, hasTouch: device.hasTouch, locale: "fr-DZ", timezoneId: "Africa/Algiers" });
}
