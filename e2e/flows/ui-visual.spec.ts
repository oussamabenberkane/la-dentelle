import type { Locator, Page } from "@playwright/test";
import { test, expect, cartWith } from "../support/fixtures";
import { SLUGS } from "../support/data";
import { bustCaches } from "../support/cache";
import { settle, signedInContext, dropKnownTodo19 } from "./_helpers";

/**
 * Visual snapshots of the main storefront screens (desktop 1440 and phone 390 only). Baselines live in
 * `e2e/flows/ui-visual.spec.ts-snapshots/` and are created with `--update-snapshots`. Photos, maps, dates,
 * times, order ids and the promo banner are masked: they change with the data and the clock.
 * Update the baselines on purpose (and review the diff) after a deliberate visual change.
 */
const SEEDED_GUEST_TRACKING = "/suivi?id=LD-90101&t=dev-guest-token-LD-90101";

test.use({ deviceScaleFactor: 1 });
// A banner (closed or paused) from a stale cached read would shift the whole page: start from fresh settings.
test.beforeAll(async () => {
  await bustCaches("settings", "catalogue", "content:home", "promos:showcase");
});
test.beforeEach(async ({ page }, testInfo) => {
  test.skip(!["desktop", "mobile"].includes(testInfo.project.name), "snapshots exist for the desktop and phone projects only");
  if (testInfo.project.name === "mobile") await page.setViewportSize({ width: 390, height: 844 });
});
test.afterEach(({ issues }) => dropKnownTodo19(issues));

/** Things whose pixels depend on data or time. */
function masks(page: Page): Locator[] {
  return [
    page.locator("img, picture, video, canvas, iframe, [data-testid=promo-showcase], [data-testid=checkout-promo-chip-showcase]"),
    page.locator("time, [data-testid=tracking-title], [data-testid=order-status]"),
    // short text leaves that carry a clock time, a relative time or an order id
    page.locator("span, p, strong, h1, h2, h3, dd, small").filter({ hasText: /\d{1,2}:\d{2}|\bil y a\b|\b\d+ min\b|LD-\d{5}|\d{1,2} (janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i }).filter({ hasNot: page.locator("p, h1, h2, h3, div") }),
  ];
}

async function shoot(page: Page, name: string, fullPage = false) {
  await settle(page);
  await page.waitForTimeout(400); // view transition and fade-ins
  await expect(page).toHaveScreenshot(`${name}.png`, {
    mask: masks(page),
    maskColor: "#888888",
    animations: "disabled",
    caret: "hide",
    fullPage,
    maxDiffPixelRatio: 0.02,
  });
}

test.describe("visual snapshots", () => {
  test("home", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });
    await shoot(page, "home");
  });

  test("menu", async ({ page }) => {
    await page.goto("/menu", { waitUntil: "load" });
    await shoot(page, "menu");
  });

  test("product", async ({ page }) => {
    await page.goto(`/menu/${SLUGS.rechta}`, { waitUntil: "load" });
    await shoot(page, "product");
  });

  test("cart", async ({ page }) => {
    await cartWith(page, [{ slug: SLUGS.rechta, quantity: 2 }]);
    await page.goto("/panier", { waitUntil: "load" });
    await expect(page.getByTestId("total").filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
    await shoot(page, "cart");
  });

  test("checkout", async ({ page }) => {
    await cartWith(page, [{ slug: SLUGS.rechta, quantity: 2 }]);
    await page.goto("/commande", { waitUntil: "load" });
    await expect(page.getByText(/Total (net|avant)/).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
    await shoot(page, "checkout");
  });

  test("tracking (seeded guest order)", async ({ page }) => {
    await page.goto(SEEDED_GUEST_TRACKING, { waitUntil: "load" });
    await expect(page.locator("main").getByRole("heading").filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
    await shoot(page, "tracking");
  });

  test("account", async ({ browser, viewport, isMobile, hasTouch }) => {
    test.setTimeout(150_000); // sign-in may wait out the shared per-IP rate limit
    const seed = await signedInContext(browser);
    const storageState = await seed.storageState();
    await seed.close();
    const ctx = await browser.newContext({ storageState, viewport, isMobile, hasTouch, deviceScaleFactor: 1, locale: "fr-DZ", timezoneId: "Africa/Algiers" });
    const page = await ctx.newPage();
    try {
      await page.goto("/compte", { waitUntil: "load" });
      await expect(page.locator("[data-testid^=profile-name]").filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
      await shoot(page, "account");
    } finally {
      await ctx.close();
    }
  });
});
