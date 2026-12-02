import { test, expect, cartWith } from "../support/fixtures";
import { bustCaches } from "../support/cache";
import { closeNow, openAllDay, setPaused } from "../support/db";
import { SLUGS } from "../support/data";
import { settle, withPool, dropKnownTodo19 } from "./_helpers";

test.afterEach(({ issues }) => dropKnownTodo19(issues));

test.describe("every state renders", () => {
  test("empty cart invites an action", async ({ page }) => {
    await page.goto("/panier", { waitUntil: "load" });
    await settle(page);
    await expect(page.getByRole("link", { name: /(Voir|Découvrir) la carte/ }).first()).toBeVisible();
  });

  test("empty favourites invites an action", async ({ page }) => {
    await page.goto("/favoris", { waitUntil: "load" });
    await settle(page);
    await expect(page.getByRole("link", { name: /carte|menu|plats/i }).first()).toBeVisible();
  });

  test("404 page gives a way forward", async ({ page, issues }) => {
    issues.ignoreHttp(/introuvable-xyz/);
    await page.goto("/introuvable-xyz", { waitUntil: "load" });
    await expect(page.getByRole("link").filter({ hasText: /carte|accueil|retour/i }).first()).toBeVisible();
    issues.console.length = 0; // browser logs the 404 document itself
  });

  test("unknown tracking link shows a message and a way forward", async ({ page, issues }) => {
    issues.ignoreHttp(/api\/orders/);
    await page.goto("/suivi?id=00000000-0000-0000-0000-000000000000&t=faux", { waitUntil: "load" });
    await settle(page);
    const text = await page.locator("main").innerText();
    expect(text.trim().length).toBeGreaterThan(20);
    await expect(page.locator("main").getByRole("link").first()).toBeVisible();
  });
});

// These three tests change shared database state (opening hours, pause switch, one product) and then expire the server caches
// through the test-only route. Other specs must not run in between, so they are serial and run once, on the desktop project;
// each one also checks a 390 px phone viewport. Everything is restored (and the caches expired again) in `finally`.
const PHONE = { width: 390, height: 844 } as const;

async function openCheckoutWithItem(page: import("@playwright/test").Page, slug: string = SLUGS.rechta) {
  await cartWith(page, [{ slug, quantity: 1 }]);
  await page.goto("/commande", { waitUntil: "load" });
  await settle(page);
}

const confirmButton = (page: import("@playwright/test").Page) => page.getByRole("button", { name: /Confirmer la commande/ }).filter({ visible: true }).first();

test.describe("ordering states through the cache switch", () => {
  test.describe.configure({ mode: "serial" });

  test("closed: the banner shows and the order cannot be confirmed", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "mutates shared opening hours: run once (phone viewport is checked inside)");
    test.setTimeout(150_000);
    await closeNow();
    try {
      await bustCaches("settings");
      for (const viewport of [null, PHONE]) {
        if (viewport) await page.setViewportSize(viewport);
        await page.goto("/menu", { waitUntil: "load" });
        const banner = page.getByRole("status").filter({ hasText: /Nous sommes fermés/ }).first();
        await expect(banner, viewport ? "phone" : "desktop").toBeVisible({ timeout: 20_000 });
        await expect(banner).toContainText("Vous pouvez déjà remplir votre panier");
        await openCheckoutWithItem(page);
        await expect(page.getByText(/Nous sommes fermés/).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
        await expect(confirmButton(page)).toBeDisabled();
      }
    } finally {
      await openAllDay();
      await bustCaches("settings");
    }
    // restored: the banner is gone again and the button is usable once the form is complete (state, not a placement)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/menu", { waitUntil: "load" });
    await settle(page);
    await expect(page.getByRole("status").filter({ hasText: /Nous sommes fermés/ })).toHaveCount(0);
  });

  test("paused: the pause message shows and the order cannot be confirmed", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "mutates shared settings: run once (phone viewport is checked inside)");
    test.setTimeout(150_000);
    await setPaused(true);
    try {
      await bustCaches("settings");
      for (const viewport of [null, PHONE]) {
        if (viewport) await page.setViewportSize(viewport);
        await page.goto("/menu", { waitUntil: "load" });
        await expect(page.getByRole("status").filter({ hasText: /suspendues|suspend|pause/i }).first(), viewport ? "phone" : "desktop").toBeVisible({ timeout: 20_000 });
        await openCheckoutWithItem(page);
        await expect(page.getByText(/suspendues|suspend|pause/i).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
        await expect(confirmButton(page)).toBeDisabled();
      }
    } finally {
      await setPaused(false);
      await bustCaches("settings");
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/menu", { waitUntil: "load" });
    await settle(page);
    await expect(page.getByRole("status").filter({ hasText: /suspendues/ })).toHaveCount(0);
  });

  test("sold out: menu card and cart show it and the dish cannot be added", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "mutates a product: run once (phone viewport is checked inside)");
    test.setTimeout(150_000);
    const today = new Date(Date.now() + 3_600_000).toISOString().slice(0, 10); // Algiers is UTC+1
    await withPool((q) => q("update products set availability = 'sold_out_today', sold_out_on = $1 where slug = $2", [today, SLUGS.makrout]));
    try {
      await bustCaches("catalogue");
      for (const viewport of [null, PHONE]) {
        if (viewport) await page.setViewportSize(viewport);
        const label = viewport ? "phone" : "desktop";
        // the menu card shows the chip and a disabled add button too
        await page.goto("/menu", { waitUntil: "load" });
        await expect(page.getByRole("button", { name: /Makrout.*épuisé aujourd'hui/i }).first(), label).toBeDisabled({ timeout: 20_000 });
        // a cart that already holds the dish: the line is flagged and checkout is blocked
        await cartWith(page, [{ slug: SLUGS.makrout, quantity: 1 }]);
        await page.goto("/panier", { waitUntil: "load" });
        await settle(page);
        await expect(page.getByText(/Épuisé aujourd'hui/).filter({ visible: true }).first(), label).toBeVisible({ timeout: 20_000 });
        await expect(page.getByText(/Retirez les plats épuisés/).filter({ visible: true }).first()).toBeVisible();
        await expect(page.getByRole("link", { name: /Passer la commande|^Commander/ }).filter({ visible: true })).toHaveCount(0);
      }
    } finally {
      await withPool((q) => q("update products set availability = 'available', sold_out_on = null where slug = $1", [SLUGS.makrout]));
      await bustCaches("catalogue");
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/menu", { waitUntil: "load" });
    await expect(page.getByRole("button", { name: /Ajouter Makrout.* au panier/i }).first()).toBeEnabled({ timeout: 20_000 });
  });

  // The product page is tagged `product:<slug>` only, which the test route cannot expire yet (CR-F2 in ORCHESTRATION.md).
  test.fixme("sold out: the product page shows it and the add button is disabled", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "mutates a product: run once");
    const today = new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);
    await withPool((q) => q("update products set availability = 'sold_out_today', sold_out_on = $1 where slug = $2", [today, SLUGS.makrout]));
    try {
      await bustCaches("catalogue");
      await page.goto(`/menu/${SLUGS.makrout}`, { waitUntil: "load" });
      await expect(page.getByText(/Épuisé aujourd'hui/).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
      await expect(page.getByRole("button", { name: /Épuisé aujourd'hui/ }).filter({ visible: true }).first()).toBeDisabled();
      await expect(page.getByRole("button", { name: /^Ajouter au panier/ }).filter({ visible: true })).toHaveCount(0);
    } finally {
      await withPool((q) => q("update products set availability = 'available', sold_out_on = null where slug = $1", [SLUGS.makrout]));
      await bustCaches("catalogue");
    }
    await page.goto(`/menu/${SLUGS.makrout}`, { waitUntil: "load" });
    await expect(page.getByRole("button", { name: /Ajouter au panier/ }).filter({ visible: true }).first()).toBeEnabled({ timeout: 20_000 });
  });
});
