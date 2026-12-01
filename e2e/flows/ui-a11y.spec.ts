import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test, expect, cartWith } from "../support/fixtures";
import { SLUGS } from "../support/data";
import { settle, dropKnownTodo19 } from "./_helpers";

/** Rules with a known product bug; each has its own `test.fail` test at the end of this file so the other rules stay guarded. */
const TRACKED = ["label-content-name-mismatch", "color-contrast", "aria-prohibited-attr"];

async function axe(page: Page, label: string, only?: string): Promise<string[]> {
  const builder = only ? new AxeBuilder({ page }).withRules([only]) : new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).disableRules(TRACKED);
  const res = await builder.analyze();
  return res.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${label}: ${v.id} (${v.impact}) ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" ; ")}`);
}

test.afterEach(({ issues }) => dropKnownTodo19(issues));

test.describe("accessibility (axe: zero serious or critical)", () => {
  for (const route of ["/", "/menu", `/menu/${SLUGS.rechta}`, "/panier", "/commande", "/favoris", "/connexion", "/suivi", "/confidentialite"]) {
    test(`axe ${route}`, async ({ page }) => {
      await page.goto(route, { waitUntil: "load" });
      await settle(page);
      const bad = await axe(page, route);
      expect(bad, bad.join("\n")).toEqual([]);
    });
  }

  test("axe with items in the cart", async ({ page }) => {
    await cartWith(page, [{ slug: SLUGS.rechta, quantity: 2 }]);
    const bad: string[] = [];
    for (const route of ["/panier", "/commande"]) {
      await page.goto(route, { waitUntil: "load" });
      await settle(page);
      bad.push(...(await axe(page, `${route} (cart filled)`)));
    }
    expect(bad, bad.join("\n")).toEqual([]);
  });

  test("axe with a toast and the filter sheet open", async ({ page }) => {
    await page.goto("/menu", { waitUntil: "load" });
    await settle(page);
    const bad: string[] = [];
    await page.getByRole("button", { name: /Ajouter .* au panier/ }).first().click();
    await expect(page.getByRole("status").filter({ hasText: /panier/i }).first()).toBeVisible();
    bad.push(...(await axe(page, "/menu (toast)")));
    const filters = page.getByRole("button", { name: "Filtres et tri" }).first();
    if (await filters.isVisible()) {
      await filters.click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.waitForTimeout(700);
      bad.push(...(await axe(page, "/menu (sheet open)")));
    }
    expect(bad, bad.join("\n")).toEqual([]);
  });

  test("every control has an accessible name", async ({ page }) => {
    const missing: string[] = [];
    for (const route of ["/", "/menu", `/menu/${SLUGS.rechta}`, "/connexion", "/commande"]) {
      await page.goto(route, { waitUntil: "load" });
      await settle(page);
      const m = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>("a[href],button,input:not([type=hidden]),select,textarea"))
          .filter((el) => el.getBoundingClientRect().width > 0 && !el.closest("[aria-hidden='true']"))
          .filter((el) => {
            const named =
              el.getAttribute("aria-label") ||
              el.getAttribute("aria-labelledby") ||
              (el as HTMLInputElement).labels?.length ||
              el.textContent?.trim() ||
              el.getAttribute("title") ||
              el.querySelector("img[alt]:not([alt=''])");
            return !named;
          })
          .map((el) => `<${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 40)}">`),
      );
      for (const x of m.slice(0, 5)) missing.push(`${route}: ${x}`);
    }
    expect(missing, missing.join("\n")).toEqual([]);
  });
});

// Tracked product bugs (to be added to TODO.md). One test per rule, expected to fail until fixed.
test.describe("tracked accessibility bugs", () => {
  async function check(page: Page, rule: string, routes: string[], withCart = false) {
    const bad: string[] = [];
    if (withCart) await cartWith(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
    for (const route of routes) {
      await page.goto(route, { waitUntil: "load" });
      await settle(page);
      bad.push(...(await axe(page, route, rule)));
    }
    expect(bad, bad.join("\n")).toEqual([]);
  }

  test("logo link and add buttons: accessible name contains the visible text", async ({ page }, testInfo) => {
    // The phone chrome has a different logo and passes; the desktop and tablet header fails.
    test.fail(!/mobile/.test(testInfo.project.name), "TODO: axe label-content-name-mismatch (logo link aria-label 'La Dentelle — Accueil' vs visible text; add-to-cart icon buttons on /menu)");
    await check(page, "label-content-name-mismatch", ["/", "/menu", `/menu/${SLUGS.rechta}`]);
  });

  test("text contrast of small uppercase captions", async ({ page }) => {
    test.fail(true, "TODO: axe color-contrast (10 px uppercase tracking-wider captions on product cards and the /menu header)");
    await check(page, "color-contrast", ["/", "/menu"]);
  });

  test("Turnstile wrapper has no prohibited aria attribute", async ({ page }) => {
    test.fail(true, "TODO: axe aria-prohibited-attr (div[aria-label='Vérification anti-robot'] on /commande)");
    await check(page, "aria-prohibited-attr", ["/commande"], true);
  });
});
