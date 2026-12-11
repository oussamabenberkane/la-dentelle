import { expect, test } from "@playwright/test";

test("an existing account must authenticate before Google can be linked", async ({ page }) => {
  let linkRequests = 0;
  await page.route("**/api/auth/link-social", async (route) => {
    linkRequests++;
    await route.fulfill({ json: { url: "/admin/connexion", redirect: false } });
  });
  await page.route("**/api/auth/sign-in/email", (route) => route.fulfill({
    status: 401,
    json: { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid credentials" },
  }));
  await page.goto("/admin/connexion?error=account_not_linked");
  await page.getByLabel("Adresse email du compte existant").fill("staff@example.com");
  await page.getByLabel("Mot de passe du compte existant").fill("wrong-password");
  await page.getByRole("button", { name: "Vérifier et lier Google" }).click();
  await expect(page.getByText("Email ou mot de passe incorrect.", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Mot de passe du compte existant")).toHaveValue("");
  expect(linkRequests).toBe(0);
  await expect(page.getByRole("link", { name: "Mot de passe oublié ?" })).toHaveAttribute("href", "/connexion?mode=oubli");
});

test("password recovery starts explicit Google linking and preserves the admin destination", async ({ page }) => {
  const requests: string[] = [];
  await page.route("**/api/auth/sign-in/email", async (route) => {
    requests.push("password");
    expect(route.request().postDataJSON()).toMatchObject({ email: "staff@example.com", password: "existing-password1" });
    await route.fulfill({ json: { user: { id: "staff", email: "staff@example.com" }, token: "test", redirect: false } });
  });
  await page.route("**/api/auth/link-social", async (route) => {
    requests.push("link");
    expect(route.request().postDataJSON()).toMatchObject({
      provider: "google",
      callbackURL: "/admin/connexion?next=%2Fadmin%2Fcommandes",
      errorCallbackURL: "/admin/connexion?error=account_not_linked&next=%2Fadmin%2Fcommandes",
    });
    // Stand in for Google's authorization URL; no real Google identity is used by this test.
    await route.fulfill({ json: { url: "/admin/connexion?linked=test", redirect: true } });
  });
  await page.goto("/admin/connexion?error=account_not_linked&next=/admin/commandes");
  await page.getByLabel("Adresse email du compte existant").fill("staff@example.com");
  await page.getByLabel("Mot de passe du compte existant").fill("existing-password1");
  await page.getByRole("button", { name: "Vérifier et lier Google" }).click();
  await expect(page).toHaveURL(/\/admin\/connexion\?linked=test$/);
  await expect(page.getByRole("button", { name: "Continuer avec Google" })).toBeVisible();
  expect(requests).toEqual(["password", "link"]);
});
