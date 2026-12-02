import { test, expect, cartWith } from "../support/fixtures";
import { SLUGS } from "../support/data";
import { settle, dropKnownTodo19 } from "./_helpers";

test.afterEach(({ issues }) => dropKnownTodo19(issues));

test.describe("loading and connection states", () => {
  test("cart: skeleton placeholders while the quote is in flight, real figures after", async ({ page }) => {
    await cartWith(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    // The quote is a Server Action: a POST carrying the `next-action` header.
    await page.route("**/panier", async (route) => {
      const req = route.request();
      if (req.method() === "POST" && req.headers()["next-action"]) await gate;
      await route.continue();
    });
    await page.goto("/panier", { waitUntil: "load" });
    const skeleton = page.locator("main .animate-pulse").filter({ visible: true }).first();
    await expect(skeleton).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("total")).toHaveCount(0);
    // the estimate stays visible meanwhile, marked as an estimate
    await expect(page.getByTitle("Estimation avant le calcul du serveur").first()).toBeVisible();
    release();
    await expect(page.getByTestId("total").filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("main .animate-pulse").filter({ visible: true })).toHaveCount(0);
  });

  test("cart: a refreshed quote dims the totals (aria-busy) and then settles", async ({ page }) => {
    await cartWith(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
    await page.goto("/panier", { waitUntil: "load" });
    await settle(page);
    await expect(page.getByTestId("total").filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
    await page.route("**/panier", async (route) => {
      if (route.request().method() === "POST" && route.request().headers()["next-action"]) await new Promise((r) => setTimeout(r, 1_500));
      await route.continue();
    });
    await page.getByRole("button", { name: "Augmenter la quantité" }).filter({ visible: true }).first().click();
    await expect(page.locator("[aria-busy=true]").filter({ visible: true }).first()).toBeVisible({ timeout: 5_000 });
    await expect(page.locator("[aria-busy=true]").filter({ visible: true })).toHaveCount(0, { timeout: 20_000 });
  });

  test("tracking: Reconnexion… appears when offline and disappears when back online", async ({ page, context, issues }) => {
    test.setTimeout(150_000);
    await page.goto("/suivi?id=LD-90101&t=dev-guest-token-LD-90101", { waitUntil: "load" });
    await expect(page.locator("main").getByRole("heading").filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
    await settle(page);
    const notice = page.getByRole("status").filter({ hasText: /Reconnexion/ });
    await expect(notice).toHaveCount(0);
    await context.setOffline(true);
    // Returning to the tab polls at once; two failed polls in a row show the notice (the timer backs off to 28 s otherwise).
    for (let i = 0; i < 2; i++) {
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await page.waitForTimeout(500);
    }
    await expect(notice).toBeVisible({ timeout: 10_000 });
    await expect(notice).toContainText("peuvent dater");
    await context.setOffline(false);
    // Evidence for the recovery: the next poll must reach the server and answer 200 (a slow dev compile can take a while),
    // and only then is the notice expected to disappear.
    const recovered = page.waitForResponse((r) => /\/api\/orders\/[^/]+\/tracking/.test(r.url()), { timeout: 60_000 });
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    const res = await recovered;
    expect(res.status(), "tracking poll after coming back online").toBe(200);
    await expect(notice, "the notice must go once a poll succeeded").toHaveCount(0, { timeout: 10_000 });
    // going offline made the polls fail on purpose
    issues.failedRequests.length = 0;
    issues.console.length = 0;
  });
});
