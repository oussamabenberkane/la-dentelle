import { test, expect } from "../support/fixtures";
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

  // Needs a cache bust: settings and catalogue reads are cached (up to 1 h) and a raw SQL change is not seen. See CR in ORCHESTRATION.md.
  test.fixme("closed: banner shown", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "mutates shared opening hours: run once");
    test.setTimeout(120_000);
    await closeNow();
    try {
      await page.goto("/menu", { waitUntil: "load" });
      await expect(page.getByRole("status").filter({ hasText: /ferm|ouvr/i }).first()).toBeVisible({ timeout: 20_000 });
    } finally {
      await openAllDay();
    }
  });

  // Needs a cache bust: settings and catalogue reads are cached (up to 1 h) and a raw SQL change is not seen. See CR in ORCHESTRATION.md.
  test.fixme("paused: banner shown", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "mutates shared settings: run once");
    test.setTimeout(120_000);
    await setPaused(true);
    try {
      await page.goto("/menu", { waitUntil: "load" });
      await expect(page.getByRole("status").filter({ hasText: /pause|suspend|momentan|prises?/i }).first()).toBeVisible({ timeout: 20_000 });
    } finally {
      await setPaused(false);
    }
  });

  // Needs a cache bust: settings and catalogue reads are cached (up to 1 h) and a raw SQL change is not seen. See CR in ORCHESTRATION.md.
  test.fixme("sold out: product shows Épuisé and cannot be added", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "mutates a product: run once");
    test.setTimeout(120_000);
    const today = new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);
    await withPool((q) => q("update products set availability = 'sold_out_today', sold_out_on = $1 where slug = $2", [today, SLUGS.makrout]));
    try {
      await page.goto(`/menu/${SLUGS.makrout}`, { waitUntil: "load" });
      await expect(page.getByText(/Épuisé/).first()).toBeVisible({ timeout: 20_000 });
      await expect(page.getByRole("button", { name: /épuisé aujourd'hui/ }).first()).toBeDisabled();
    } finally {
      await withPool((q) => q("update products set availability = 'available', sold_out_on = null where slug = $1", [SLUGS.makrout]));
    }
  });
});
