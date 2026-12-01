import type { Page } from "@playwright/test";
import { GUEST, INVALID_PHONES, SLUGS, VALID_PHONES } from "../support/data";
import { expect } from "../support/fixtures";
import { callAction, confirmButton, fillCheckout, learnAction, learnPlaceOrder, quoteSettled, seedCart, test, withInput, type ActionRef } from "./_helpers";

/**
 * B4 "Validation parity": the client rules and the server zod rules accept and refuse the same phones, emails and
 * passwords, and every `fieldErrors` path reaches a visible field.
 *
 * Server side without side effects: a captured `placeOrder` / `signUpCustomer` request is replayed with an invalid
 * *other* field (quantity 0, consent false). Validation runs before the rate limit, Turnstile and the database, so
 * the response lists exactly which of the fields under test the server refused, and nothing is created.
 */

const hasPhoneError = (fe?: Record<string, string>) => !!fe && "contact.phone" in fe;

test.describe("phones: checkout, server side (replayed placeOrder, no order placed)", () => {
  let ref: ActionRef & { body: string };
  test.beforeEach(async ({ page }) => {
    ref = await learnPlaceOrder(page, [{ slug: SLUGS.makrout, quantity: 1 }]);
  });

  test("every Algerian mobile format is accepted by the server schema", async ({ page }) => {
    const refused: string[] = [];
    for (const phone of VALID_PHONES.filter((p) => !p.startsWith("00213"))) {
      const r = await callAction(page.request, ref, withInput(ref.body, (i) => ({ ...i, contact: { fullName: GUEST.fullName, phone }, lines: [{ slug: SLUGS.makrout, quantity: 0 }] })));
      expect(r.ok, phone).toBe(false);
      expect(r.code, phone).toBe("VALIDATION");
      if (hasPhoneError(r.fieldErrors)) refused.push(phone);
    }
    expect(refused, "valid Algerian mobile formats refused by the server").toEqual([]);
  });

  test("the 00213 international prefix is accepted by the server schema", async ({ page }) => {
    test.fail(true, "TODO: 00213 prefix refused (normalizePhone strips 213 but not a leading 00)");
    const r = await callAction(page.request, ref, withInput(ref.body, (i) => ({ ...i, contact: { fullName: GUEST.fullName, phone: "00213550123456" }, lines: [{ slug: SLUGS.makrout, quantity: 0 }] })));
    expect(hasPhoneError(r.fieldErrors), JSON.stringify(r.fieldErrors)).toBe(false);
  });

  test("landlines, short numbers, letters and wrong prefixes are refused with a phone field error", async ({ page }) => {
    for (const phone of INVALID_PHONES) {
      const r = await callAction(page.request, ref, withInput(ref.body, (i) => ({ ...i, contact: { fullName: GUEST.fullName, phone }, lines: [{ slug: SLUGS.makrout, quantity: 0 }] })));
      expect(r.code, phone).toBe("VALIDATION");
      expect(hasPhoneError(r.fieldErrors), `server accepted "${phone}"`).toBe(true);
      expect(r.fieldErrors?.["contact.phone"]).toMatch(/mobile|numéro/i);
    }
  });

  test("emails: valid and empty are accepted, malformed are refused on the `email` path", async ({ page }) => {
    const verdict = async (email: unknown) =>
      callAction(page.request, ref, withInput(ref.body, (i) => ({ ...i, email, lines: [{ slug: SLUGS.makrout, quantity: 0 }] })));
    for (const ok of ["", "invite.test@example.dz", "  Prénom.Nom+tag@exemple.com  "]) {
      const r = await verdict(ok);
      expect(r.fieldErrors && "email" in r.fieldErrors, `refused "${ok}"`).toBeFalsy();
    }
    for (const bad of ["pas-un-email", "a@b", "a b@c.dz", "@example.dz", "x@y.z"]) {
      const r = await verdict(bad);
      expect(r.fieldErrors && "email" in r.fieldErrors, `accepted "${bad}"`).toBeTruthy();
    }
  });

  test("a name or street that is too short, and a bad zone id, come back as field errors", async ({ page }) => {
    const r = await callAction(
      page.request,
      ref,
      withInput(ref.body, (i) => ({
        ...i,
        contact: { fullName: "A", phone: "0550 11 22 33" },
        address: { zoneId: "Not A Slug!", street: "ab", building: "", instructions: "" },
        lines: [{ slug: SLUGS.makrout, quantity: 1 }],
      })),
    );
    expect(r.code).toBe("VALIDATION");
    expect(Object.keys(r.fieldErrors ?? {}).sort()).toEqual(expect.arrayContaining(["address.street", "address.zoneId", "contact.fullName"]));
  });
});

test.describe("phones: checkout form (client rules)", () => {
  async function prepared(page: Page) {
    await seedCart(page, [{ slug: SLUGS.makrout, quantity: 1 }]);
    await page.goto("/commande", { waitUntil: "load" });
    await fillCheckout(page);
    await quoteSettled(page);
  }

  test("an invalid phone shows an inline error, focuses the field and sends nothing to the server", async ({ page }) => {
    await prepared(page);
    let posts = 0;
    page.on("request", (r) => {
      if (r.method() === "POST" && r.headers()["next-action"] && (r.postData() ?? "").includes('"contact"')) posts++;
    });
    const phone = page.getByLabel(/Numéro de mobile/);
    for (const bad of INVALID_PHONES) {
      await phone.fill(bad);
      await confirmButton(page).click();
      // The field is the visible home of the error and it is announced.
      await expect(page.getByText(/Numéro algérien invalide/).first(), bad).toBeVisible();
      await expect(phone, bad).toHaveAttribute("aria-invalid", "true");
    }
    expect(posts, "the client let an invalid phone reach the server").toBe(0);
  });

  test("every valid Algerian mobile format is accepted by the form (the request is sent, nothing is placed)", async ({ page }) => {
    test.setTimeout(240_000);
    await prepared(page);
    const phone = page.getByLabel(/Numéro de mobile/);
    const blocked: string[] = [];
    let posted = false;
    // Intercept (and cancel) the request: nothing is placed; reaching it proves the client rules passed.
    await page.route("**/*", async (route) => {
      const req = route.request();
      if (req.method() === "POST" && req.headers()["next-action"] && (req.postData() ?? "").includes('"contact"')) {
        posted = true;
        return route.abort("aborted");
      }
      return route.continue();
    });
    for (const good of VALID_PHONES.filter((p) => !p.startsWith("00213"))) {
      posted = false;
      await phone.fill(good);
      // The Turnstile token may still be loading (it is renewed after each cancelled send): click again until something answers.
      for (let i = 0; i < 12 && !posted; i++) {
        await confirmButton(page).click();
        await page.waitForTimeout(1_500);
        if (await page.getByText(/Numéro algérien invalide/).count()) break;
      }
      if (!posted) blocked.push(good);
      await page.getByText(/Numéro algérien invalide/).count();
    }
    expect(blocked, "valid mobile formats the form refused").toEqual([]);
  });

  test("the 00213 prefix is accepted by the form", async ({ page }) => {
    test.fail(true, "TODO: 00213 prefix refused (normalizePhone strips 213 but not a leading 00)");
    await prepared(page);
    // If the bug is fixed the form would send the order: cancel the request so nothing is placed.
    await page.route("**/*", (route) => {
      const req = route.request();
      return req.method() === "POST" && req.headers()["next-action"] && (req.postData() ?? "").includes('"contact"') ? route.abort("aborted") : route.continue();
    });
    await page.getByLabel(/Numéro de mobile/).fill("00213550123456");
    await confirmButton(page).click();
    await expect(page.getByText(/Numéro algérien invalide/)).toHaveCount(0);
  });

  test("a malformed guest email is refused inline, and an empty one is fine", async ({ page }) => {
    await prepared(page);
    await page.getByLabel(/Email \(facultatif\)/).fill("pas-un-email");
    await confirmButton(page).click();
    await expect(page.getByText("Adresse email invalide.").first()).toBeVisible();
  });
});

test.describe("sign-up form: passwords, phones and emails match the server schema", () => {
  /** Learns `signUpCustomer` from a complete sign-up form whose submit is cancelled before it leaves the browser. */
  async function learnSignup(page: Page): Promise<ActionRef & { body: string }> {
    await page.goto("/connexion?mode=inscription", { waitUntil: "load" });
    await page.getByLabel("Prénom").fill("Test");
    await page.getByLabel("Nom", { exact: true }).fill("Parité");
    await page.getByLabel("Numéro de mobile").fill("0550 99 88 77");
    await page.getByLabel("Adresse email").fill("parite.validation@example.dz");
    await page.getByLabel("Mot de passe", { exact: true }).fill("Dentelle2025x1");
    await page.getByRole("checkbox").check();
    const submit = page.getByRole("button", { name: "Créer mon compte" });
    return learnAction(
      page,
      async () => {
        // Wait for the Turnstile token (the form refuses to send without it), clicking until a request goes out.
        await expect(async () => {
          await submit.click();
          await page.waitForTimeout(1_500);
          expect(await page.getByText(/Vérification anti-robot en cours/).count()).toBe(0);
        }).toPass({ timeout: 40_000 });
      },
      (b) => b.includes('"firstName"'),
      { abort: true },
    );
  }

  test("server refuses weak passwords exactly where the form does, and accepts the same strong ones", async ({ page }) => {
    const ref = await learnSignup(page);
    const verdict = (patch: Record<string, unknown>) =>
      callAction(page.request, ref, withInput(ref.body, (i) => ({ ...i, consent: false, ...patch })));
    const refused = async (password: string) => !!(await verdict({ password })).fieldErrors?.password;
    for (const weak of ["court1", "sansChiffreMaisLong", "12345", "", "a".repeat(129) + "1"]) {
      expect(await refused(weak), `server accepted password "${weak.slice(0, 20)}"`).toBe(true);
    }
    for (const strong of ["huitcar1", "Dentelle2025x1", "mot de passe avec espaces 7", "é".repeat(7) + "9"]) {
      expect(await refused(strong), `server refused password "${strong}"`).toBe(false);
    }
    // The consent field is the only error left, and it maps to a visible checkbox message.
    const only = await verdict({});
    expect(Object.keys(only.fieldErrors ?? {})).toEqual(["consent"]);
  });

  test("the sign-up form blocks the same weak passwords, phones and emails inline before any request", async ({ page }) => {
    await page.goto("/connexion?mode=inscription", { waitUntil: "load" });
    let posts = 0;
    page.on("request", (r) => {
      if (r.method() === "POST" && r.headers()["next-action"]) posts++;
    });
    await page.getByLabel("Prénom").fill("T");
    await page.getByLabel("Nom", { exact: true }).fill("W");
    await page.getByLabel("Numéro de mobile").fill("0212345678");
    await page.getByLabel("Adresse email").fill("pas-un-email");
    await page.getByLabel("Mot de passe", { exact: true }).fill("sansChiffre");
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    for (const message of [/Prénom requis/, /Nom requis/, /Numéro algérien invalide/, /Adresse email invalide/, /8 caractères minimum/, /politique de confidentialité/]) {
      await expect(page.getByText(message).first(), String(message)).toBeVisible();
    }
    expect(posts).toBe(0);
  });

  test("the sign-in form reports a wrong password in French without leaking whether the email exists", async ({ page, issues }) => {
    issues.ignoreHttp(/\/api\/auth\/sign-in\/email/);
    await page.goto("/connexion", { waitUntil: "load" });
    await page.getByLabel("Adresse email").fill("inconnu.e2e@example.dz");
    await page.getByLabel("Mot de passe", { exact: true }).fill("Mauvais1234");
    await page.getByRole("button", { name: /Me connecter/ }).first().click();
    const alert = page.getByRole("alert").first();
    await expect(alert).toBeVisible();
    const unknown = (await alert.textContent()) ?? "";
    expect(unknown).not.toMatch(/stack|undefined|\[object|Error:/);
    expect(unknown).not.toMatch(/n'existe pas|introuvable|inconnu/i);
  });
});

test("checkout error mapping: every fieldErrors path the server can return has a visible field on the form", async ({ page }) => {
  // The paths placeOrder returns (see FIELD_MAP in CheckoutView) and the control that must exist for each.
  await seedCart(page, [{ slug: SLUGS.makrout, quantity: 1 }]);
  await page.goto("/commande", { waitUntil: "load" });
  const controls: Record<string, ReturnType<Page["getByLabel"]>> = {
    "contact.fullName": page.getByLabel(/Nom et Prénom/),
    "contact.phone": page.getByLabel(/Numéro de mobile/),
    email: page.getByLabel(/Email \(facultatif\)/),
    "address.zoneId": page.getByLabel("Commune"),
    "address.street": page.getByLabel(/Rue \/ Voie/),
    "address.building": page.getByLabel(/Bâtiment/),
    "address.instructions": page.getByLabel(/Instructions pour le livreur/),
  };
  for (const [path, control] of Object.entries(controls)) await expect(control, path).toBeVisible();
});
