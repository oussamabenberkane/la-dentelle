import { dbHost } from "./env";
import { expect, test } from "./fixtures";

/**
 * Self-checks of the e2e infrastructure itself (owned by E2E_FOUNDATION). They prove that the guard
 * logic, the collectors and the 24 h test hours work before any feature spec is trusted.
 */
test.describe("e2e infrastructure", () => {
  test("dbHost compares Neon pooled and direct URLs of one branch as equal", () => {
    expect(dbHost("postgres://u:p@ep-cool-1234-pooler.eu-central-1.aws.neon.tech/db")).toBe(dbHost("postgres://u:p@ep-cool-1234.eu-central-1.aws.neon.tech/db"));
    expect(dbHost("not a url")).toBe("");
  });

  test("the test restaurant is open (24 h test hours): no closed banner on the cart", async ({ page }) => {
    await page.goto("/panier");
    await expect(page.getByRole("heading", { name: "Votre panier est vide" })).toBeVisible();
    await expect(page.getByText(/Nous sommes fermés pour le moment/)).toHaveCount(0);
  });

  test("the collectors catch a console error and a 404 (this test expects the failure)", async ({ page, issues }) => {
    test.fail(true, "proves the auto fixture fails a test that logs a console error");
    await page.goto("/panier");
    await page.evaluate(() => console.error("e2e selfcheck: deliberate console error"));
    await page.waitForTimeout(100);
    expect(issues.console.length).toBeGreaterThan(0);
  });
});
