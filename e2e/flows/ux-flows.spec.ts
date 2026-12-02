import { test, expect, cartWith } from "../support/fixtures";
import { bustCaches } from "../support/cache";
import { CART_KEY, GUEST, SLUGS, VALID_PHONES } from "../support/data";
import { FORBIDDEN_COPY, dropKnownTodo19, signedInContext, signedInContextLike, awaitCaptcha, fillAndSubmitGuest, settle } from "./_helpers";

test.afterEach(({ issues }) => dropKnownTodo19(issues));

test.describe("click budget", () => {
  test("home to a placed guest order within budget", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "creates a real order: run once");
    test.setTimeout(120_000);
    await bustCaches("settings"); // a stale cached "paused" read (the DB was reset by SQL) would block the order
    let clicks = 0;
    const click = async (loc: ReturnType<typeof page.locator>) => {
      await loc.click();
      clicks++;
    };
    await page.goto("/", { waitUntil: "load" });
    await settle(page);
    // product from home: at most 2 clicks (card, or menu then card)
    const card = page.locator(`a[href="/menu/${SLUGS.rechta}"]`).filter({ visible: true }).first();
    if (await card.isVisible().catch(() => false)) {
      await click(card);
    } else {
      await click(page.getByRole("link", { name: /carte|menu/i }).first());
      await click(page.locator(`a[href="/menu/${SLUGS.rechta}"]`).filter({ visible: true }).first());
    }
    const afterProduct = clicks;
    await page.waitForURL(/\/menu\//);
    await settle(page);
    await click(page.getByRole("button", { name: /Ajouter au panier|Ajouter/ }).last());
    const afterAdd = clicks;
    // checkout in at most 2 clicks: toast link / cart, then "Commander"
    await page.goto("/panier", { waitUntil: "load" });
    await settle(page);
    await click(page.getByRole("link", { name: /Commander|Passer|Finaliser|Valider/i }).first());
    await page.waitForURL(/\/commande/);
    const afterCheckout = clicks;
    const beforeSubmit = clicks;
    const orderId = await fillAndSubmitGuest(page, GUEST); // the submit click is the last one
    clicks++;
    testInfo.annotations.push({ type: "click-count", description: `product=${afterProduct} add=${afterAdd - afterProduct} checkout=${afterCheckout - afterAdd} submit=${clicks - beforeSubmit} total=${clicks}` });
    expect(orderId).toBeTruthy();
    expect(afterProduct, "clicks to a product page from home").toBeLessThanOrEqual(2);
    expect(afterAdd - afterProduct, "clicks to add").toBeLessThanOrEqual(1);
    expect(afterCheckout - afterAdd, "clicks to reach checkout (cart page is visited by URL here, so link click only)").toBeLessThanOrEqual(2);
    expect(clicks, "total clicks from / to a placed order").toBeLessThanOrEqual(6);
  });
});

test.describe("feedback on actions", () => {
  test("add to cart gives a toast and updates the badge; one toast at a time per action", async ({ page }) => {
    await page.goto("/menu", { waitUntil: "load" });
    await settle(page);
    await page.getByRole("button", { name: /Ajouter .* au panier/ }).first().click();
    const toasts = page.getByRole("status").filter({ hasText: /ajouté/i });
    await expect(toasts.first()).toBeVisible();
    await expect(toasts).toHaveCount(1);
    const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}").cart?.length ?? 0, CART_KEY);
    expect(stored).toBe(1);
    await expect(page.locator('a[href="/panier"]').filter({ visible: true }).first()).toContainText("1");
  });

  test("quantity change on the cart updates the total", async ({ page }) => {
    await cartWith(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
    await page.goto("/panier", { waitUntil: "load" });
    await settle(page);
    const before = await page.locator("main").innerText();
    await page.getByRole("button", { name: "Augmenter la quantité" }).first().click();
    await expect.poll(async () => page.locator("main").innerText()).not.toBe(before);
  });

  test("favourite toggles with a visible state", async ({ page }) => {
    await page.goto(`/menu/${SLUGS.rechta}`, { waitUntil: "load" });
    await settle(page);
    const fav = page.getByRole("button", { name: /aux favoris|des favoris/ }).first();
    const label = await fav.getAttribute("aria-label");
    await fav.click();
    await expect(page.getByRole("button", { name: label === null || /Ajouter/.test(label) ? /Retirer .* des favoris/ : /Ajouter .* aux favoris/ }).first()).toBeVisible();
  });

  test("checkout: errors are inline and focus goes to the first invalid field", async ({ page }) => {
    await cartWith(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
    await page.goto("/commande", { waitUntil: "load" });
    await settle(page);
    await expect(page.getByText(/Total (net|avant)/).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: /Confirmer la commande/ }).first().click();
    const first = page.getByLabel(/Nom et Prénom/);
    await expect(first).toBeFocused();
    await expect(page.getByText(/Indiquez/).first()).toBeVisible();
  });

  test("checkout: submit shows a loading state and cannot double-submit", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "creates a real order: run once");
    test.setTimeout(120_000);
    await cartWith(page, [{ slug: SLUGS.boureks, quantity: 1 }]);
    const posts: string[] = [];
    page.on("request", (r) => {
      // Server Actions are POSTs to the page URL; the quote refresh also POSTs, so count only the ones carrying the order form (the guest's name).
      if (r.method() === "POST" && /\/commande/.test(r.url()) && (r.postData() ?? "").includes("Invit")) posts.push(r.url());
    });
    await page.goto("/commande", { waitUntil: "load" });
    await page.getByLabel(/Nom et Prénom/).fill(GUEST.fullName);
    await page.getByLabel(/Numéro de mobile/).fill(GUEST.phone);
    await page.getByLabel("Commune").selectOption({ label: "Hydra / Sidi Yahia" });
    await page.getByLabel(/Rue \/ Voie/).fill(GUEST.street);
    await page.getByLabel(/Bâtiment/).fill(GUEST.building);
    await expect(page.getByText(/Total net à régler/).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
    const confirm = page.getByRole("button", { name: /Confirmer la commande/ }).filter({ visible: true }).first();
    await expect(confirm).toBeEnabled({ timeout: 20_000 });
    await awaitCaptcha(page);
    await confirm.dblclick();
    await page.waitForURL(/confirmation\?id=/, { timeout: 30_000 });
    expect(posts.length, `submit POSTs: ${posts.join(", ")}`).toBeLessThanOrEqual(1);
  });
});

test.describe("navigation", () => {
  test("cart survives a reload", async ({ page }) => {
    await cartWith(page, [{ slug: SLUGS.rechta, quantity: 2 }]);
    await page.goto("/panier", { waitUntil: "load" });
    await settle(page);
    await expect(page.getByText(/Rechta/).filter({ visible: true }).first()).toBeVisible();
    await page.reload();
    await settle(page);
    await expect(page.getByText(/Rechta/).filter({ visible: true }).first()).toBeVisible();
  });

  test("cart is shared with a second tab", async ({ page, context }) => {
    await cartWith(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
    const tab2 = await context.newPage();
    await tab2.goto("/panier", { waitUntil: "load" });
    await settle(tab2);
    await expect(tab2.getByText(/Rechta/).filter({ visible: true }).first()).toBeVisible();
  });

  test("browser back returns to the previous page", async ({ page }) => {
    await page.goto("/menu", { waitUntil: "load" });
    await settle(page);
    await page.locator(`a[href="/menu/${SLUGS.rechta}"]`).filter({ visible: true }).first().click();
    await page.waitForURL(/\/menu\/rechta/);
    await page.goBack();
    await expect(page).toHaveURL(/\/menu$/);
    await expect(page.locator("main")).toBeVisible();
  });

  test("deep link to a product works cold", async ({ page }) => {
    await page.goto(`/menu/${SLUGS.rechta}`, { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Rechta/);
  });

  test("sign-in returns to the originating page (?next=)", async ({ page }) => {
    await page.goto("/connexion?next=/favoris", { waitUntil: "load" });
    await settle(page);
    await page.getByLabel("Adresse email").first().fill("amine.benali@example.dz");
    await page.getByLabel("Mot de passe").first().fill("dentelle2025");
    await page.getByRole("button", { name: /Me connecter/ }).last().click();
    await page.waitForURL(/\/favoris/, { timeout: 30_000 });
  });

  test("protected account page sends a signed-out visitor to sign-in with ?next=", async ({ page }) => {
    await page.goto("/compte", { waitUntil: "load" });
    await page.waitForURL(/connexion/);
    expect(page.url()).toMatch(/next=/);
  });

  for (const route of ["/", "/menu", "/panier", "/commande", "/favoris", "/connexion", "/suivi", "/confidentialite", "/introuvable-xyz"]) {
    test(`${route} offers a way forward`, async ({ page, issues }) => {
      test.setTimeout(120_000); // cold dev-server compile
      issues.ignoreHttp(/introuvable-xyz/); // the deliberate unknown URL answers 404
      await page.goto(route, { waitUntil: "load" });
      await settle(page);
      expect(await page.locator("a[href], button").count(), `links and buttons on ${route}`).toBeGreaterThanOrEqual(2);
      if (route === "/introuvable-xyz") issues.console.length = 0; // the browser logs the 404 document itself
    });
  }

  test("sign-in offers no social buttons while the Google keys are empty, and never mentions Facebook", async ({ page }) => {
    for (const path of ["/connexion", "/connexion?mode=signup"]) {
      await page.goto(path, { waitUntil: "load" });
      await settle(page);
      await expect(page.getByRole("button", { name: /Facebook|Google|Apple/i })).toHaveCount(0);
      await expect(page.getByText(/Connexion express/)).toHaveCount(0);
      const html = await page.content();
      expect(html, `${path} mentions Facebook`).not.toMatch(/facebook/i);
    }
  });
});

test.describe("no redundant messaging", () => {
  test("at most one banner and three toasts; the closed notice is not repeated as a toast", async ({ page }) => {
    await page.goto("/menu", { waitUntil: "load" });
    await settle(page);
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: /Ajouter .* au panier/ }).nth(i).click();
    await page.waitForTimeout(700); // let the exit animation of the oldest toast finish
    expect(await page.getByRole("status").filter({ hasText: /ajouté/i }).count()).toBeLessThanOrEqual(3);
    const banners = await page.locator("[role=status]").filter({ hasText: /Vous pouvez déjà remplir votre panier/ }).count();
    expect(banners).toBeLessThanOrEqual(1);
  });
});

test.describe("forms", () => {
  test("checkout inputs carry autocomplete and mobile keyboards", async ({ page }) => {
    await cartWith(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
    await page.goto("/commande", { waitUntil: "load" });
    await settle(page);
    const phone = page.getByLabel(/Numéro de mobile/);
    await expect(phone).toHaveAttribute("type", "tel");
    await expect(phone).toHaveAttribute("inputmode", "tel");
    await expect(phone).toHaveAttribute("autocomplete", /tel/);
    const email = page.getByLabel(/Email \(facultatif\)/);
    await expect(email).toHaveAttribute("type", "email");
    await expect(email).toHaveAttribute("inputmode", "email");
    await expect(email).toHaveAttribute("autocomplete", "email");
    await expect(page.getByLabel(/Nom et Prénom/)).toHaveAttribute("autocomplete", "name");
    await expect(page.getByLabel(/Rue \/ Voie/)).toHaveAttribute("autocomplete", /address-line1/);
  });

  test("sign-in inputs carry autocomplete", async ({ page }) => {
    await page.goto("/connexion", { waitUntil: "load" });
    await settle(page);
    await expect(page.getByLabel("Adresse email").first()).toHaveAttribute("type", "email");
    await expect(page.getByLabel("Adresse email").first()).toHaveAttribute("autocomplete", "email");
    await expect(page.getByLabel("Mot de passe").first()).toHaveAttribute("autocomplete", "current-password");
  });

  test("phone field accepts pasted formats", async ({ page }) => {
    await cartWith(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
    await page.goto("/commande", { waitUntil: "load" });
    await settle(page);
    const phone = page.getByLabel(/Numéro de mobile/);
    for (const value of VALID_PHONES) {
      await phone.fill(value);
      await expect(phone).not.toHaveValue("");
      await phone.blur();
      await expect(page.getByText(/numéro.*invalide|invalide/i), `phone "${value}"`).toHaveCount(0);
    }
  });

  test("keyboard-only completion of the checkout form", async ({ page }, testInfo) => {
    test.skip(/mobile/.test(testInfo.project.name), "keyboard path is a desktop concern");
    await cartWith(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
    await page.goto("/commande", { waitUntil: "load" });
    await settle(page);
    await page.getByLabel(/Nom et Prénom/).focus();
    await page.keyboard.type(GUEST.fullName);
    await page.keyboard.press("Tab");
    await page.keyboard.type("0550112233");
    await expect(page.getByLabel(/Nom et Prénom/)).toHaveValue(GUEST.fullName);
    await expect(page.getByLabel(/Numéro de mobile/)).not.toHaveValue("");
  });
});

test.describe("copy", () => {
  for (const route of ["/", "/menu", `/menu/${SLUGS.rechta}`, "/panier", "/commande", "/favoris", "/connexion", "/suivi", "/confidentialite"]) {
    test(`no placeholder or raw values in the visible text of ${route}`, async ({ page }) => {
      test.setTimeout(120_000); // cold dev-server compile
      await cartWith(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
      await page.goto(route, { waitUntil: "load" });
      await settle(page);
      const text = await page.locator("body").innerText();
      const m = text.match(FORBIDDEN_COPY);
      expect(m ? `"${m[0]}" near "${text.slice(Math.max(0, (m.index ?? 0) - 30), (m.index ?? 0) + 30).replace(/\s+/g, " ")}"` : null).toBeNull();
    });
  }

  test("pages are French", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    const text = (await page.locator("main").innerText()).toLowerCase();
    expect(text).not.toMatch(/\b(add to cart|checkout|sign in|loading\.\.\.|my account)\b/);
  });

  test("signed-in checkout has no hydration or nested form error", async ({ browser }) => {
    test.setTimeout(150_000); // sign-in may wait out the shared per-IP rate limit
    const ctx = await signedInContext(browser);
    const page = await ctx.newPage();
    const errs: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning") errs.push(m.text());
    });
    await page.goto("/menu", { waitUntil: "load" });
    await page.evaluate(([k]) => localStorage.setItem(k, JSON.stringify({ version: 2, cart: [{ slug: "rechta-imperiale", quantity: 1 }], favorites: [] })), [CART_KEY]);
    await page.goto("/commande", { waitUntil: "load" });
    await settle(page);
    await page.waitForTimeout(1_500);
    expect(errs.filter((e) => /cannot be a descendant|hydrat/i.test(e))).toEqual([]);
    await ctx.close();
  });

  test("a reused promo code gives a message", async ({ browser, viewport, isMobile, hasTouch }) => {
    test.setTimeout(150_000); // sign-in may wait out the shared per-IP rate limit
    const ctx = await signedInContextLike(browser, { viewport, isMobile, hasTouch });
    const page = await ctx.newPage();
    await page.goto("/menu", { waitUntil: "load" });
    await page.evaluate(([k]) => localStorage.setItem(k, JSON.stringify({ version: 2, cart: [{ slug: "rechta-imperiale", quantity: 1 }], favorites: [] })), [CART_KEY]);
    await page.goto("/commande", { waitUntil: "load" });
    await settle(page);
    await page.getByRole("button", { name: /code promo/i }).filter({ visible: true }).first().click();
    await page.getByRole("textbox", { name: /code/i }).filter({ visible: true }).fill("BIENVENUE-AMINE");
    await page.getByRole("button", { name: "Appliquer" }).filter({ visible: true }).click();
    // the code is refused (used up or already used by this customer) with a French message in a role=alert
    const msg = page.getByRole("alert").filter({ hasText: /limite d'utilisation|déjà utilisé|invalide|expiré|n'est plus valable/i }).filter({ visible: true }).first();
    await expect(msg).toBeVisible({ timeout: 10_000 });
    // the field stays visible so the diner can retry or remove the code
    await expect(page.getByRole("textbox", { name: /code/i }).filter({ visible: true })).toHaveCount(1);
    await ctx.close();
  });
});
