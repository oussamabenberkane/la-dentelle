import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test, expect, cartWith } from "../support/fixtures";
import { SLUGS } from "../support/data";
import { settle, dropKnownTodo19 } from "./_helpers";

/** Rules with a known open product bug (none today); each would get its own `test.fail` test below so the other rules stay guarded. */
const TRACKED: string[] = []; // all three former product bugs are fixed; the rules are part of the main axe runs now

async function axe(page: Page, label: string, only?: string, skip: string[] = []): Promise<string[]> {
  const builder = only ? new AxeBuilder({ page }).withRules([only]) : new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).disableRules([...TRACKED, ...skip]);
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
    bad.push(...(await axe(page, "/menu (toast)", undefined, ["label-content-name-mismatch"]))); // the "Ajouté" state is its own test below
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

// Former product bugs, one test per rule so a regression names its rule.
test.describe("formerly tracked accessibility rules", () => {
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

  test("logo link and add buttons: accessible name contains the visible text", async ({ page }) => {
    // The phone chrome has a different logo and passes; the desktop and tablet header fails.
    await check(page, "label-content-name-mismatch", ["/", "/menu", `/menu/${SLUGS.rechta}`]);
  });

  test("text contrast of small uppercase captions", async ({ page }) => {
    await check(page, "color-contrast", ["/", "/menu"]);
  });

  test("Turnstile wrapper has no prohibited aria attribute", async ({ page }) => {
    await check(page, "aria-prohibited-attr", ["/commande"], true);
  });

  test("target size: every interactive target is at least 24 px (hero dots included)", async ({ page }) => {
    await check(page, "target-size", ["/", "/menu", `/menu/${SLUGS.rechta}`, "/connexion"]);
  });

  // After a click the add button shows "Ajouté": its aria-label must carry that text too (WCAG 2.5.3, label in name).
  test("add button keeps its visible text in its accessible name right after adding", async ({ page }) => {
    await page.goto("/menu", { waitUntil: "load" });
    await settle(page);
    await page.getByRole("button", { name: /Ajouter .* au panier/ }).filter({ visible: true }).first().click();
    await expect(page.getByRole("status").filter({ hasText: /panier/i }).first()).toBeVisible();
    const bad = await axe(page, "/menu (just added)", "label-content-name-mismatch");
    expect(bad, bad.join("\n")).toEqual([]);
  });
});
