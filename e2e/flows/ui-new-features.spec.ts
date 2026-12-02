import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "../support/fixtures";
import { withPool, settle, dropKnownTodo19 } from "./_helpers";

/** Rules with a tracked product bug (see ui-a11y.spec.ts): the header logo link and 10 px captions, not this page. */
const TRACKED = ["label-content-name-mismatch", "color-contrast", "aria-prohibited-attr"];

test.afterEach(({ issues }) => dropKnownTodo19(issues));

test.describe("privacy policy", () => {
  test("provisional banner, legal placeholders, headings", async ({ page }) => {
    await page.goto("/confidentialite", { waitUntil: "load" });
    await settle(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Politique de confidentialité");
    await expect(page.getByRole("note").filter({ hasText: "Texte provisoire" })).toBeVisible();
    const text = await page.locator("main").innerText();
    const placeholders = text.match(/À COMPLÉTER/g) ?? [];
    expect(placeholders.length, "visible [À COMPLÉTER : …] placeholders").toBeGreaterThanOrEqual(8);
    expect(text).toMatch(/Nous contacter/);
  });

  for (const width of [320, 1440]) {
    test(`no horizontal overflow at ${width} px`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "desktop", "sets its own viewport: run once");
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/confidentialite", { waitUntil: "load" });
      await settle(page);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, "horizontal overflow in px").toBeLessThanOrEqual(0);
    });
  }

  test("axe: no serious or critical violation", async ({ page }) => {
    await page.goto("/confidentialite", { waitUntil: "load" });
    await settle(page);
    const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).disableRules(TRACKED).analyze();
    const bad = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" ; ")}`);
    expect(bad, bad.join("\n")).toEqual([]);
  });
});

test.describe("expired guest tracking link", () => {
  // No delivered guest order is seeded, so a throw-away copy of the seeded guest order LD-90101 is made, delivered 6 h ago
  // (the link lives 5 h after the end of the order), and removed afterwards. The copy shares LD-90101's token hash.
  const ID = "LD-99871";
  const TOKEN = "dev-guest-token-LD-90101";

  test("shows the French message with a way to the menu and to sign-in", async ({ page, issues }, testInfo) => {
    issues.ignoreHttp(/api\/orders/);
    test.skip(testInfo.project.name !== "desktop", "creates and removes a database row: run once");
    test.setTimeout(90_000);
    await withPool((q) =>
      q(
        `delete from orders where id = '${ID}';
         create temp table t_order as select * from orders where id = 'LD-90101';
         update t_order set id = '${ID}', status = 'livree', delivered_at = now() - interval '6 hours', updated_at = now() - interval '6 hours';
         insert into orders select * from t_order;`,
      ),
    );
    try {
      // fresh (not yet 5 h): the link still works; checked first with a 4 h old copy
      await withPool((q) => q(`update orders set delivered_at = now() - interval '4 hours', updated_at = now() - interval '4 hours' where id = '${ID}'`));
      await page.goto(`/suivi?id=${ID}&t=${TOKEN}`, { waitUntil: "load" });
      await expect(page.getByText(`${ID}`).first()).toBeVisible({ timeout: 20_000 });
      await expect(page.getByText("Ce lien de suivi a expiré")).toHaveCount(0);
      // expired
      await withPool((q) => q(`update orders set delivered_at = now() - interval '6 hours', updated_at = now() - interval '6 hours' where id = '${ID}'`));
      await page.goto(`/suivi?id=${ID}&t=${TOKEN}`, { waitUntil: "load" });
      await expect(page.getByRole("heading", { name: "Ce lien de suivi a expiré" })).toBeVisible({ timeout: 20_000 });
      await expect(page.getByText(/5 heures après la fin de la commande/)).toBeVisible();
      await expect(page.getByRole("link", { name: "Voir le menu" })).toHaveAttribute("href", "/menu");
      const signIn = page.getByRole("link", { name: "Me connecter" });
      await expect(signIn).toHaveAttribute("href", new RegExp(`/connexion\\?next=${encodeURIComponent(`/suivi?id=${ID}`).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
      // nothing about the order leaks on the expired page
      const body = await page.locator("main").innerText();
      expect(body).not.toMatch(/Invité|Merabet|Yacine|Rue Hamdani|661/);
      // the tracking API answers "gone" without data
      const api = await page.request.get(`/api/orders/${ID}/tracking?t=${TOKEN}`);
      expect(api.status()).toBe(404);
    } finally {
      await withPool((q) => q(`delete from orders where id = '${ID}'`));
    }
  });
});
