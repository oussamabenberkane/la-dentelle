import { test as base, expect, type APIRequestContext, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { isAllowed } from "./console-allowlist";
import { ALGIERS_POINT, CART_KEY, DEMO_CUSTOMER, GUEST, STAFF, type StaffRole } from "./data";

const DEV_SERVER = process.env.E2E_DEV === "1";

/** What the collectors saw during one test. */
export interface Issues {
  console: string[];
  pageErrors: string[];
  failedRequests: string[];
  httpErrors: string[];
  /** Ignore responses whose URL matches (a spec that forces a 4xx on purpose declares it here). */
  ignoreHttp(pattern: RegExp): void;
}

interface Fixtures {
  /** Auto fixture: fails the test at the end if any unallowed console error, hydration warning, page error, failed request or 4xx/5xx was seen. */
  issues: Issues;
  baseOrigin: string;
}

export const test = base.extend<Fixtures>({
  baseOrigin: async ({ baseURL }, provide) => {
    if (!baseURL) throw new Error("e2e: baseURL is not set");
    await provide(baseURL);
  },
  issues: [
    async ({ page }, provide, testInfo) => {
      const ignored: RegExp[] = [];
      const issues: Issues = { console: [], pageErrors: [], failedRequests: [], httpErrors: [], ignoreHttp: (p) => void ignored.push(p) };
      page.on("console", (m) => {
        const type = m.type();
        if (type !== "error" && type !== "warning") return;
        const text = m.text();
        if (isAllowed(text, DEV_SERVER)) return;
        issues.console.push(`${type}: ${text.slice(0, 1800)} @ ${page.url()}`);
      });
      page.on("pageerror", (e) => {
        if (!isAllowed(String(e), DEV_SERVER)) issues.pageErrors.push(`${e.name}: ${e.message}`.slice(0, 300));
      });
      page.on("requestfailed", (r) => {
        const failure = r.failure()?.errorText ?? "";
        if (/ERR_ABORTED|NS_BINDING_ABORTED/.test(failure)) return; // navigations and cancelled prefetches
        const line = `${r.method()} ${r.url()} ${failure}`;
        if (isAllowed(line, DEV_SERVER)) return;
        issues.failedRequests.push(line);
      });
      page.on("response", (r) => {
        if (r.status() < 400 || ignored.some((p) => p.test(r.url()))) return;
        issues.httpErrors.push(`${r.status()} ${r.request().method()} ${r.url()}`);
      });
      await provide(issues);
      const all = [...issues.console, ...issues.pageErrors, ...issues.failedRequests, ...issues.httpErrors];
      if (all.length) {
        await testInfo.attach("issues.txt", { body: all.join("\n"), contentType: "text/plain" });
        expect.soft(all, `console/network issues:\n${all.join("\n")}`).toEqual([]);
      }
    },
    { auto: true },
  ],
});

export { expect };

// ---------------------------------------------------------------------------- auth helpers

async function signInEmail(ctx: BrowserContext, email: string, password: string): Promise<void> {
  const base = process.env.BETTER_AUTH_URL ?? "";
  const res = await ctx.request.post(`${base}/api/auth/sign-in/email`, { data: { email, password }, headers: { origin: base } });
  if (!res.ok()) throw new Error(`e2e: sign-in as ${email} failed with ${res.status()} (rate limit? 10 per minute per IP)`);
}

/** New browser context signed in as a customer. Default: the seeded demo customer. */
export async function asCustomer(browser: Browser, email: string = DEMO_CUSTOMER.email, password: string = DEMO_CUSTOMER.password): Promise<BrowserContext> {
  const ctx = await browser.newContext();
  await signInEmail(ctx, email, password);
  return ctx;
}

/**
 * New browser context signed in as dev staff. The dev staff login is forced OFF in production builds,
 * so this only works against `next dev` (`E2E_DEV=1`). Specs that need staff are tagged with `requireDevServer()`.
 */
export async function asStaff(browser: Browser, role: StaffRole, contextOptions: Parameters<Browser["newContext"]>[0] = {}): Promise<BrowserContext> {
  if (!DEV_SERVER) throw new Error("e2e: asStaff() needs the dev server (E2E_DEV=1); the dev staff login is disabled in production builds. See docs/qa/E2E.md.");
  const ctx = await browser.newContext(contextOptions);
  const base = process.env.BETTER_AUTH_URL ?? "";
  const res = await ctx.request.post(`${base}/api/auth/dev-staff/sign-in`, { data: { email: STAFF[role] }, headers: { origin: base } });
  if (!res.ok()) throw new Error(`e2e: dev staff login as ${role} failed with ${res.status()}`);
  return ctx;
}

/** Skips a spec when the server is a production build. */
export function requireDevServer(t: typeof test): void {
  t.skip(!DEV_SERVER, "needs E2E_DEV=1 (dev staff login is disabled in production builds)");
}

// ---------------------------------------------------------------------------- storefront helpers

/** Puts lines in the cart (slug + quantity only, like the app does) before the next navigation. */
export async function cartWith(page: Page, lines: { slug: string; quantity: number }[]): Promise<void> {
  await page.goto("/menu", { waitUntil: "load" });
  await page.evaluate(([key, cart]) => localStorage.setItem(key as string, JSON.stringify({ version: 2, cart, favorites: [] })), [CART_KEY, lines] as const);
}

export interface PlacedOrder {
  orderId: string;
  /** `/suivi?id=…&t=…` for guests. */
  trackingPath: string;
}

/** Guest checkout through the real UI. Assumes the cart is filled and the restaurant is open (24 h test hours). */
export async function placeGuestOrder(page: Page, opts: { zoneLabel?: string } = {}): Promise<PlacedOrder> {
  await page.goto("/commande", { waitUntil: "load" });
  await page.getByLabel(/Nom et Prénom/).fill(GUEST.fullName);
  await page.getByLabel(/Numéro de mobile/).fill(GUEST.phone);
  await page.getByLabel(/Email \(facultatif\)/).fill(GUEST.email);
  await page.getByLabel("Commune").selectOption({ label: opts.zoneLabel ?? "Hydra / Sidi Yahia" });
  await page.getByLabel(/Rue \/ Voie/).fill(GUEST.street);
  await page.getByLabel(/Bâtiment/).fill(GUEST.building);
  const confirm = page.getByRole("button", { name: /Confirmer la commande/ }).first();
  await expect(confirm).toBeEnabled();
  // The Turnstile test key answers within a few seconds; the quote must also have settled.
  await expect(page.getByText(/Total net à régler/).first()).toBeVisible({ timeout: 20_000 });
  await confirm.click();
  await page.waitForURL(/commande\/confirmation\?id=/, { timeout: 30_000 });
  const url = new URL(page.url());
  const orderId = url.searchParams.get("id") ?? "";
  const token = url.searchParams.get("t");
  return { orderId, trackingPath: `/suivi?id=${orderId}${token ? `&t=${token}` : ""}` };
}

/** Real `POST /api/courier/position` through a courier staff context. */
export async function postCourierPosition(request: APIRequestContext, orderId: string, point: { lat: number; lng: number } = ALGIERS_POINT, extra: Record<string, unknown> = {}) {
  return request.post("/api/courier/position", {
    data: { orderId, lat: point.lat, lng: point.lng, accuracy: 15, recordedAt: Date.now(), ...extra },
    headers: { origin: process.env.BETTER_AUTH_URL ?? "" },
  });
}
