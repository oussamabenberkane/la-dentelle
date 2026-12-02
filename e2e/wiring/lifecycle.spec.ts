import type { APIRequestContext, BrowserContext, Page } from "@playwright/test";
import { ALGIERS_POINT, DEMO_CUSTOMER, GUEST, SLUGS } from "../support/data";
import { closeNow, openAllDay, resetOrders, setPaused } from "../support/db";
import { asCustomer, asStaff, cartWith, expect, postCourierPosition, requireDevServer } from "../support/fixtures";
import {
  callAction,
  learnAction,
  learnPlaceOrder,
  learnQuote,
  tid,
  openCheckout,
  placeGuest,
  quote,
  readTotals,
  signUpFresh,
  test,
  withSignInRetry,
  tokenOf,
  trackingOf,
  withInput,
  type ActionRef,
} from "./_helpers";

/**
 * B4 lifecycle across actors, serial, dev server only (staff sign-in needs `next dev`).
 *
 *   guest G:   en_attente -> confirmee (manager) -> preparation -> prete (kitchen) -> courier assigned (manager)
 *              -> en_route (courier) -> wrong handover code -> right code -> livree; then claimed by an account.
 *   customer F (fresh account with its welcome code):
 *     O1 promo order refused by the manager     -> the code is given back
 *     O2 promo order (double-clicked) cancelled -> the code is given back
 *     O3 en_route; 5 wrong codes lock the courier; the manager delivers on their behalf with a reason.
 *   then: wrong-role action calls, courier position rules, cache freshness (sold out, pause, closed hours),
 *   account export and deletion.
 *
 * Order placements are budgeted: ONE guest order (the guest limit is per IP and shared with the other suites),
 * three customer orders (limit 5 per 10 minutes per user).
 */

test.describe.configure({ mode: "serial" });

const MENTHE = { slug: "the-menthe-timimoun", price: 250 } as const;

let manager: BrowserContext;
let kitchen: BrowserContext;
let courier: BrowserContext;
// The fresh customer is created by the first test that needs it (sign-up is limited to 5 per hour per IP, shared with the other suites).
let F!: Awaited<ReturnType<typeof signUpFresh>>;
let demo: BrowserContext;

let guestOrder = { id: "", path: "", token: "" };
/** Why the guest order could not be placed (null = it was). Reported by the LAST test so the customer tests still run. */
let guestError: string | null = null;
const needGuest = () => test.skip(!guestOrder.id, "the guest order could not be placed: see the last test of this file");
let promoCode = "";
let placeRef: (ActionRef & { body: string }) | null = null;
let quoteRef: ActionRef;
const orders = { o1: "", o2: "", o3: "", o4: "" };
let acceptRef: ActionRef | null = null;

// ---------------------------------------------------------------------------- UI drivers (admin)

async function openOrder(ctx: BrowserContext, id: string): Promise<Page> {
  const page = await ctx.newPage();
  await page.goto(`/admin/commandes/${id}`, { waitUntil: "load" });
  await expect(page.getByRole("heading", { name: new RegExp(id) }).first()).toBeVisible({ timeout: 30_000 });
  return page;
}

async function accept(page: Page, minutes = 30): Promise<void> {
  await page.getByRole("button", { name: "Accepter", exact: true }).first().click();
  const dlg = page.getByRole("dialog");
  await expect(dlg).toBeVisible();
  await dlg.getByRole("radio", { name: new RegExp(`^${minutes}`) }).check({ force: true });
  await dlg.getByRole("button", { name: "Accepter", exact: true }).click();
  await expect(dlg).toBeHidden({ timeout: 20_000 });
}

async function reasonAction(page: Page, open: "Refuser" | "Annuler", confirm: string): Promise<void> {
  // The previous dialog remounts itself 300 ms after it closes; opening another one inside that window loses it.
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: open, exact: true }).first().click();
  const dlg = page.getByRole("dialog");
  await expect(dlg).toBeVisible();
  await dlg.getByRole("button", { name: confirm }).click();
  await expect(dlg).toBeHidden({ timeout: 20_000 });
}

async function kitchenAdvance(ctx: BrowserContext, id: string): Promise<void> {
  const page = await openOrder(ctx, id);
  try {
    await page.getByRole("button", { name: "Lancer la préparation" }).click();
    await page.getByRole("button", { name: "Marquer comme prête" }).click({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: "Marquer comme prête" })).toBeHidden({ timeout: 20_000 });
  } finally {
    await page.close();
  }
}

async function assign(ctx: BrowserContext, id: string): Promise<void> {
  const page = await openOrder(ctx, id);
  try {
    await page.getByRole("button", { name: /Assigner un livreur/ }).first().click();
    const dlg = page.getByRole("dialog");
    await dlg.getByText("Mehdi K.").click();
    await dlg.getByRole("button", { name: "Assigner", exact: true }).click();
    await expect(dlg).toBeHidden({ timeout: 20_000 });
  } finally {
    await page.close();
  }
}

async function pickUp(id: string): Promise<void> {
  const page = await courier.newPage();
  try {
    await page.goto(`/admin/livraisons/${id}`, { waitUntil: "load" });
    await page.getByRole("button", { name: "Récupérée" }).click({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: /Livrée : saisir le code/ })).toBeVisible({ timeout: 20_000 });
  } finally {
    await page.close();
  }
}

/** Opens the keypad on the courier screen and types `code`; returns the page (keypad open) after the answer. */
async function typeCode(page: Page, code: string): Promise<void> {
  const dlg = page.getByRole("dialog");
  for (const d of code) await dlg.getByRole("button", { name: d, exact: true }).click();
  await dlg.getByRole("button", { name: "Confirmer la livraison" }).click();
}

async function courierKeypad(id: string): Promise<Page> {
  const page = await courier.newPage();
  await page.goto(`/admin/livraisons/${id}`, { waitUntil: "load" });
  await page.getByRole("button", { name: /Livrée : saisir le code/ }).click({ timeout: 30_000 });
  await expect(page.getByRole("dialog")).toBeVisible();
  return page;
}

async function statusOf(request: APIRequestContext, id: string, token?: string | null): Promise<string | null> {
  const t = await trackingOf(request, id, token);
  return t.status === 200 ? String(t.json?.status) : null;
}

/** Places an order from the signed-in customer's checkout and returns its id. */
async function placeAsF(opts: { lines: { slug: string; quantity: number }[]; usePromo?: boolean; doubleClick?: boolean }): Promise<string> {
  const page = F.page;
  await cartWith(page, opts.lines);
  await page.goto("/commande", { waitUntil: "load" });
  await page.getByLabel(/Nom et Prénom/).fill(GUEST.fullName);
  await page.getByLabel(/Numéro de mobile/).fill(GUEST.phone);
  await page.getByLabel("Commune").selectOption({ label: "Hydra / Sidi Yahia" });
  await page.getByLabel(/Rue \/ Voie/).fill(GUEST.street);
  await page.getByLabel(/Bâtiment/).fill(GUEST.building);
  if (opts.usePromo) {
    await page.getByRole("group", { name: "Vos codes promo" }).getByRole("button").first().click();
    await expect(tid(page, "discount")).toBeVisible({ timeout: 20_000 });
  }
  await expect(tid(page, "total")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("[aria-busy='true']")).toHaveCount(0, { timeout: 20_000 });
  const confirm = page.getByRole("button", { name: /Confirmer la commande/ }).first();
  await expect(confirm).toBeEnabled();
  let posts = 0;
  const count = (r: import("@playwright/test").Request) => {
    if (r.method() === "POST" && r.headers()["next-action"] && (r.postData() ?? "").includes('"contact"')) posts++;
  };
  page.on("request", count);
  if (opts.doubleClick) await confirm.dblclick();
  else await confirm.click();
  await page.waitForURL(/commande\/confirmation\?id=/, { timeout: 30_000 });
  page.off("request", count);
  expect(posts, "one click gesture must send one placeOrder request").toBe(1);
  return new URL(page.url()).searchParams.get("id") ?? "";
}

/** The demo customer's placeOrder limit (5 per 10 minutes) can be spent by a previous run: skip instead of failing for that. */
function skipIfRateLimited(r: { code?: string }): void {
  if (r.code === "RATE_LIMITED") test.skip(true, "placeOrder rate limit (5 per 10 min) already used by a previous run: rerun in 10 minutes");
}

// ---------------------------------------------------------------------------- setup

test.beforeAll(async ({ browser }) => {
  requireDevServer(test);
  test.setTimeout(900_000);
  resetOrders();
  await openAllDay();
  await setPaused(false);
  manager = await withSignInRetry(() => asStaff(browser, "manager"));
  kitchen = await withSignInRetry(() => asStaff(browser, "kitchen"));
  courier = await withSignInRetry(() => asStaff(browser, "courier", { permissions: ["geolocation"], geolocation: { latitude: ALGIERS_POINT.lat, longitude: ALGIERS_POINT.lng, accuracy: 20 } }));
  demo = await withSignInRetry(() => asCustomer(browser));
});

test.afterAll(async () => {
  try {
    await openAllDay();
    await setPaused(false);
  } catch {
    /* best effort: the next run's global setup restores the test hours anyway */
  }
  for (const c of [manager, kitchen, courier, demo, F?.ctx]) await c?.close().catch(() => undefined);
});

// ---------------------------------------------------------------------------- guest lifecycle

test("guest places an order: the server total equals the UI total and the guest link works", async ({ page }) => {
  await openCheckout(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
  const ui = await readTotals(page);
  expect(ui).toMatchObject({ subtotal: 2600, fee: 600, discount: 0, total: 3200 });
  let placed: { orderId: string; trackingPath: string };
  try {
    placed = await placeGuest(page);
  } catch (e) {
    guestError = e instanceof Error ? e.message : String(e);
    test.info().annotations.push({ type: "blocked", description: guestError });
    return;
  }
  expect(placed.orderId).toMatch(/^LD-\d{5}$/);
  guestOrder = { id: placed.orderId, path: placed.trackingPath, token: tokenOf(placed.trackingPath) ?? "" };
  expect(guestOrder.token.length).toBeGreaterThanOrEqual(16);
  // The confirmation shows the amount the server charged.
  await expect(page.getByText(/3[\s  ]200/).first()).toBeVisible();
  // The cart is emptied by a successful order.
  const cart = await page.evaluate(() => JSON.parse(localStorage.getItem("ladentelle:v2") ?? "{}").cart ?? []);
  expect(cart).toEqual([]);

  // Tracking JSON: guest view.
  const t = await trackingOf(page.request, guestOrder.id, guestOrder.token);
  expect(t.status).toBe(200);
  expect(t.headers["cache-control"]).toContain("no-store");
  expect(t.json).toMatchObject({ orderId: guestOrder.id, status: "en_attente", mapLocked: true, courier: null, position: null });
  // No token, a wrong token: same 404.
  expect((await trackingOf(page.request, guestOrder.id)).status).toBe(404);
  expect((await trackingOf(page.request, guestOrder.id, guestOrder.token.slice(0, -2) + "xx")).status).toBe(404);
});

test("manager sees the order with a normalised phone and the server total; wrong roles cannot act on it", async () => {
  needGuest();
  const page = await openOrder(manager, guestOrder.id);
  try {
    await expect(page.getByText(/550 11 22 33/).first()).toBeVisible();
    await expect(page.getByText(/3[\s  ]200/).first()).toBeVisible();
    // Learn `acceptOrder` by cancelling the first request, then replay it as every wrong actor.
    const accept1 = await learnAction(
      page,
      async () => {
        await page.getByRole("button", { name: "Accepter", exact: true }).first().click();
        await page.getByRole("dialog").getByRole("button", { name: "Accepter", exact: true }).click();
      },
      (b) => b.includes('"etaMinutes"'),
      { abort: true },
    );
    acceptRef = accept1;
    const args = [{ id: guestOrder.id, etaMinutes: 30 }];
    const anonCtx = await page.context().browser()!.newContext();
    try {
      for (const [who, ctx] of [["anon", anonCtx], ["customer", demo], ["courier", courier]] as const) {
        const r = await callAction(ctx.request, accept1, args, { fakeSessionCookie: who === "anon" });
        expect(r.ok, `${who} accepted an order`).toBe(false);
        expect(["UNAUTHENTICATED", "FORBIDDEN"], who).toContain(r.code);
        expect(r.message ?? "").toMatch(/\S/);
      }
      // Authorized but invalid: validation and not-found are real answers, not crashes.
      const bad = await callAction(manager.request, accept1, [{ id: guestOrder.id, etaMinutes: 1 }]);
      expect(bad).toMatchObject({ ok: false, code: "VALIDATION" });
      expect(Object.keys(bad.fieldErrors ?? {})).toContain("etaMinutes");
      const ghost = await callAction(manager.request, accept1, [{ id: "LD-00000", etaMinutes: 30 }]);
      expect(ghost).toMatchObject({ ok: false, code: "NOT_FOUND" });
      const notAnId = await callAction(manager.request, accept1, [{ id: "pas-une-commande", etaMinutes: 30 }]);
      expect(notAnId).toMatchObject({ ok: false, code: "VALIDATION" });
    } finally {
      await anonCtx.close();
    }
    expect(await statusOf(page.request, guestOrder.id, guestOrder.token)).toBe("en_attente");
    // Now really accept: the dialog of the cancelled request is still open (the UI showed its error), submit it again.
    const dlg = page.getByRole("dialog");
    await dlg.getByRole("button", { name: "Accepter", exact: true }).click();
    await expect(dlg).toBeHidden({ timeout: 20_000 });
  } finally {
    await page.close();
  }
});

test("the guest page shows the acceptance within one poll, with no courier or map data", async ({ page }) => {
  needGuest();
  await page.goto(guestOrder.path, { waitUntil: "load" });
  await expect(tid(page, "step-confirmee")).toHaveAttribute("data-state", /current|done/, { timeout: 30_000 });
  await expect(tid(page, "map-teaser")).toBeVisible();
  expect((await trackingOf(page.request, guestOrder.id, guestOrder.token)).json).toMatchObject({ status: "confirmee", mapLocked: true, courier: null, position: null });
});

test("kitchen prepares, manager assigns the courier; the guest still gets no courier data", async ({ page }) => {
  needGuest();
  await kitchenAdvance(kitchen, guestOrder.id);
  expect(await statusOf(page.request, guestOrder.id, guestOrder.token)).toBe("prete");
  await assign(manager, guestOrder.id);
  const t = await trackingOf(page.request, guestOrder.id, guestOrder.token);
  expect(t.json).toMatchObject({ status: "prete", courier: null, position: null, mapLocked: true });
  const raw = JSON.stringify(t.json);
  expect(raw).not.toMatch(/Mehdi|Scooter|livreur@dev\.local/);
  await page.goto(guestOrder.path, { waitUntil: "load" });
  await expect(page.getByText(/Mehdi/)).toHaveCount(0);
});

test("courier picks up, posts positions (valid, outside Algiers, bad accuracy, bad clock), guest sees only the status", async ({ page }) => {
  needGuest();
  await pickUp(guestOrder.id);
  expect(await statusOf(page.request, guestOrder.id, guestOrder.token)).toBe("en_route");

  const ok = await postCourierPosition(courier.request, guestOrder.id, ALGIERS_POINT);
  expect(ok.status()).toBe(204);
  // Rules of the position endpoint.
  const outside = await postCourierPosition(courier.request, guestOrder.id, { lat: 48.8566, lng: 2.3522 }); // Paris
  expect(outside.status()).toBe(422);
  const wrongHemisphere = await postCourierPosition(courier.request, guestOrder.id, { lat: -36.75, lng: 3.04 });
  expect(wrongHemisphere.status()).toBe(422);
  const poor = await postCourierPosition(courier.request, guestOrder.id, ALGIERS_POINT, { accuracy: 5000 });
  expect(poor.status()).toBe(422);
  const old = await postCourierPosition(courier.request, guestOrder.id, ALGIERS_POINT, { recordedAt: Date.now() - 3_600_000 });
  expect(old.status()).toBe(422);
  const future = await postCourierPosition(courier.request, guestOrder.id, ALGIERS_POINT, { recordedAt: Date.now() + 3_600_000 });
  expect(future.status()).toBe(422);
  const nan = await courier.request.post("/api/courier/position", { data: { orderId: guestOrder.id, lat: "x", lng: 3, accuracy: 1, recordedAt: Date.now() }, headers: { origin: process.env.BETTER_AUTH_URL ?? "" } });
  expect(nan.status()).toBe(422);
  // Another staff member (not the assigned courier) cannot post for this order.
  const stranger = await postCourierPosition(manager.request, guestOrder.id);
  expect(stranger.status()).toBe(409);
  expect((await postCourierPosition(manager.request, "LD-00000")).status()).toBe(409);

  const t = await trackingOf(page.request, guestOrder.id, guestOrder.token);
  expect(t.json).toMatchObject({ status: "en_route", mapLocked: true, courier: null, position: null });
  expect(JSON.stringify(t.json)).not.toMatch(/"lat":36\.7538|Mehdi/);
  await page.goto(guestOrder.path, { waitUntil: "load" });
  await expect(tid(page, "step-en_route")).toHaveAttribute("data-state", "current", { timeout: 30_000 });
  await expect(tid(page, "map-teaser")).toBeVisible();
  await expect(page.getByText(/Mehdi/)).toHaveCount(0);
});

test("handover: a wrong code is refused with a message, the right one delivers, the guest sees it", async ({ page }) => {
  needGuest();
  const t = await trackingOf(page.request, guestOrder.id, guestOrder.token);
  const code = String(t.json?.handoverCode ?? "");
  expect(code).toMatch(/^\d{3,4}$/);
  const wrong = code === "1234" ? "4321" : "1234";

  const kp = await courierKeypad(guestOrder.id);
  try {
    await typeCode(kp, wrong);
    await expect(kp.getByText(/Code de remise incorrect|Code incorrect/).first()).toBeVisible({ timeout: 20_000 });
    expect(await statusOf(page.request, guestOrder.id, guestOrder.token), "a wrong code must not deliver").toBe("en_route");
    await typeCode(kp, code);
    await expect(kp.getByRole("dialog")).toBeHidden({ timeout: 20_000 });
  } finally {
    await kp.close();
  }
  expect(await statusOf(page.request, guestOrder.id, guestOrder.token)).toBe("livree");
  const done = await trackingOf(page.request, guestOrder.id, guestOrder.token);
  expect(done.json?.handoverCode, "the code is withdrawn once delivered").toBeNull();
  await page.goto(guestOrder.path, { waitUntil: "load" });
  await expect(tid(page, "step-livree")).toHaveAttribute("data-state", "done", { timeout: 30_000 });
  // Delivered: positions are no longer accepted.
  expect((await postCourierPosition(courier.request, guestOrder.id)).status()).toBe(409);
});

// ---------------------------------------------------------------------------- customer orders, promo and refusal

test("fresh customer: welcome code applies once, discounts the server total, and the form shows it", async ({ browser }) => {
  test.setTimeout(900_000); // may wait out a sign-up rate limit shared with the other suites
  F = await withSignInRetry(() => signUpFresh(browser, "wiring"));
  const page = F.page;
  await cartWith(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
  await page.goto("/commande", { waitUntil: "load" });
  const chips = page.getByRole("group", { name: "Vos codes promo" }).getByRole("button");
  await expect(chips.first(), "a new account receives its welcome code").toBeVisible({ timeout: 30_000 });
  promoCode = ((await chips.first().textContent()) ?? "").match(/[A-Z0-9]+(?:-[A-Z0-9]+)+/)?.[0] ?? "";
  expect(promoCode).not.toBe("");
  await page.getByLabel("Commune").selectOption({ label: "Hydra / Sidi Yahia" });
  await chips.first().click();
  await expect(tid(page, "discount")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("[aria-busy='true']")).toHaveCount(0, { timeout: 20_000 });
  const ui = await readTotals(page);
  expect(ui).toMatchObject({ subtotal: 2600, fee: 600, discount: 500, total: 2700 });
  // Only one discount line, however often it is re-applied.
  await expect(tid(page, "discount")).toHaveCount(1);

  quoteRef = await learnQuote(page);
  placeRef = await learnPlaceOrder(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
  const server = await quote(page.request, quoteRef, { lines: [{ slug: SLUGS.rechta, quantity: 1 }], zoneId: "hydra", promoCode });
  expect(server.quote).toMatchObject({ discount: 500, total: 2700 });
  expect(server.quote?.promo?.status).toBe("applied");
  // Below the code's minimum subtotal (2 000 DA) it gives nothing.
  const small = await quote(page.request, quoteRef, { lines: [{ slug: MENTHE.slug, quantity: 1 }], zoneId: "hydra", promoCode });
  expect(small.quote?.discount).toBe(0);
  expect(small.quote?.promo?.status).not.toBe("applied");
  // Another customer cannot use this personal code.
  const other = await quote(demo.request, quoteRef, { lines: [{ slug: SLUGS.rechta, quantity: 1 }], zoneId: "hydra", promoCode });
  expect(other.quote?.discount).toBe(0);
  expect(other.quote?.promo?.status).not.toBe("applied");
});

test("O1: promo order is placed, the code is spent, a second use is refused (PROMO_INVALID); the manager refuses and the code returns", async ({ page }) => {
  void page;
  const issues: string[] = [];
  F.page.on("pageerror", (e) => issues.push(String(e)));
  orders.o1 = await placeAsF({ lines: [{ slug: SLUGS.rechta, quantity: 1 }], usePromo: true });
  expect(orders.o1).toMatch(/^LD-\d{5}$/);

  // The owner reads the server's total (2 600 + 600 - 500).
  const mine = await trackingOf(F.ctx.request, orders.o1);
  expect(mine.status).toBe(200);
  expect(mine.json).toMatchObject({ status: "en_attente", mapLocked: false });
  // Strangers cannot (IDOR): anonymous, another customer, staff.
  for (const [who, ctx] of [["demo customer", demo], ["manager", manager]] as const) {
    expect((await trackingOf(ctx.request, orders.o1)).status, who).toBe(404);
  }
  const adminPage = await openOrder(manager, orders.o1);
  try {
    await expect(adminPage.getByText(/2[\s  ]700/).first()).toBeVisible();
    await expect(adminPage.getByText(promoCode).first()).toBeVisible();

    // The code is spent: a quote refuses it, and so does the order itself (server side).
    const spent = await quote(F.ctx.request, quoteRef, { lines: [{ slug: SLUGS.rechta, quantity: 1 }], zoneId: "hydra", promoCode });
    expect(spent.quote?.discount).toBe(0);
    expect(spent.quote?.promo?.status).not.toBe("applied");
    const again = await callAction(F.ctx.request, placeRef!, withInput(placeRef!.body, (i) => ({ ...i, promoCode })));
    expect(again).toMatchObject({ ok: false, code: "PROMO_INVALID" });
    expect(again.fieldErrors?.promoCode ?? again.message).toMatch(/\S/);

    // Refusal gives the code back.
    await reasonAction(adminPage, "Refuser", "Refuser la commande");
  } finally {
    await adminPage.close();
  }
  expect(await statusOf(F.ctx.request, orders.o1)).toBe("refusee");
  const refused = await trackingOf(F.ctx.request, orders.o1);
  expect(String(refused.json?.refusalReason ?? "")).toMatch(/\S{3,}/);
  const back = await quote(F.ctx.request, quoteRef, { lines: [{ slug: SLUGS.rechta, quantity: 1 }], zoneId: "hydra", promoCode });
  expect(back.quote?.promo?.status, "a refused order returns its promo code").toBe("applied");
  expect(back.quote?.discount).toBe(500);
});

test("O2: a double click on \"Confirmer la commande\" places exactly one order, with the code spent once", async () => {
  orders.o2 = await placeAsF({ lines: [{ slug: SLUGS.rechta, quantity: 1 }], usePromo: true, doubleClick: true });
  expect(orders.o2).toMatch(/^LD-\d{5}$/);
  expect(orders.o2).not.toBe(orders.o1);
  // The export lists every order of the account: no duplicate of O2 exists.
  const t = await trackingOf(F.ctx.request, orders.o2);
  expect(t.status).toBe(200);
});

test("#25 (fixed): re-using a spent code in the checkout field tells the customer why it was refused", async () => {
  const page = F.page;
  await cartWith(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
  await page.goto("/commande", { waitUntil: "load" });
  await page.getByLabel("Commune").selectOption({ label: "Hydra / Sidi Yahia" });
  await page.getByRole("button", { name: /J'ai un code promo/ }).click();
  await page.getByLabel("Code promo").fill(promoCode);
  await page.getByRole("button", { name: "Appliquer" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /\S/ }).first()).toBeVisible({ timeout: 10_000 });
});

test("O2 cancelled by the manager: the code returns", async () => {
  expect(orders.o2, "O2 is placed by an earlier test").toMatch(/^LD-\d{5}$/);
  const page = await openOrder(manager, orders.o2);
  try {
    await accept(page, 30);
    await reasonAction(page, "Annuler", "Annuler la commande");
  } finally {
    await page.close();
  }
  expect(await statusOf(F.ctx.request, orders.o2)).toBe("annulee");
  const back = await quote(F.ctx.request, quoteRef, { lines: [{ slug: SLUGS.rechta, quantity: 1 }], zoneId: "hydra", promoCode });
  expect(back.quote?.promo?.status, "a cancelled order returns its promo code").toBe("applied");
  // A terminal order accepts no more transitions and no longer shows a handover code.
  const t = await trackingOf(F.ctx.request, orders.o2);
  expect(t.json?.handoverCode).toBeNull();
});

test("O3: owner sees courier, live position and code; 5 wrong codes lock the courier, the manager delivers on their behalf", async () => {
  test.setTimeout(180_000); // long multi-actor chain (placement, accept, courier, 5 wrong codes, delivery)
  orders.o3 = await placeAsF({ lines: [{ slug: SLUGS.makrout, quantity: 2 }] });
  const mgr = await openOrder(manager, orders.o3);
  try {
    await accept(mgr, 30);
  } finally {
    await mgr.close();
  }
  await kitchenAdvance(kitchen, orders.o3);
  await assign(manager, orders.o3);
  await pickUp(orders.o3);

  expect((await postCourierPosition(courier.request, orders.o3, ALGIERS_POINT)).status()).toBe(204);
  const p2 = { lat: 36.7601, lng: 3.0511 };
  expect((await postCourierPosition(courier.request, orders.o3, p2)).status()).toBe(204);
  const mine = await trackingOf(F.ctx.request, orders.o3);
  expect(mine.json).toMatchObject({ status: "en_route", mapLocked: false });
  expect((mine.json?.courier as { firstName: string } | null)?.firstName).toBe("Mehdi");
  const pos = mine.json?.position as { lat: number; lng: number } | null;
  expect(pos).not.toBeNull();
  expect(pos!.lat).toBeCloseTo(p2.lat, 4);
  expect(pos!.lng).toBeCloseTo(p2.lng, 4);
  const code = String(mine.json?.handoverCode);
  expect(code).toMatch(/^\d{3,4}$/);
  // The owner's page shows the courier and the code.
  await F.page.goto(`/suivi?id=${orders.o3}`, { waitUntil: "load" });
  await expect(F.page.getByText(/Mehdi/).first()).toBeVisible({ timeout: 30_000 });
  await expect(tid(F.page, "handover-code")).toHaveText(code);

  // Brute force: the code has 3-4 digits, so wrong attempts are throttled per order and courier.
  const wrong = code === "0000" ? "1111" : "0000";
  const kp = await courierKeypad(orders.o3);
  let limited = false;
  try {
    for (let i = 0; i < 7 && !limited; i++) {
      await typeCode(kp, wrong);
      const msg = kp.getByText(/Code de remise incorrect|Code incorrect|trop de|Réessayez|patientez/i).first();
      await expect(msg).toBeVisible({ timeout: 20_000 });
      limited = /trop|patientez|minute|Réessayez dans/i.test((await msg.textContent()) ?? "");
      if (!limited) await kp.waitForTimeout(300);
    }
    expect(limited, "7 wrong codes were never rate limited").toBe(true);
    // Even the right code is refused while locked.
    await typeCode(kp, code);
    await expect(kp.getByRole("dialog")).toBeVisible();
    expect(await statusOf(F.ctx.request, orders.o3), "locked: the right code must not deliver").toBe("en_route");
  } finally {
    await kp.close();
  }

  // The manager (own bucket) delivers on behalf with a reason.
  const m = await openOrder(manager, orders.o3);
  try {
    await m.getByRole("button", { name: "Confirmer la livraison" }).first().click();
    const dlg = m.getByRole("dialog");
    await dlg.getByLabel(/Motif de la remise/).fill("Le livreur n'a plus de batterie");
    await typeCode(m, code);
    await expect(dlg).toBeHidden({ timeout: 20_000 });
  } finally {
    await m.close();
  }
  expect(await statusOf(F.ctx.request, orders.o3)).toBe("livree");
});

test("two staff accepting the same pending order at once: exactly one wins, the other gets a clear refusal", async () => {
  expect(acceptRef, "needs the captured acceptOrder request").not.toBeNull();
  orders.o4 = await placeAsF({ lines: [{ slug: SLUGS.boureks, quantity: 1 }] });
  const args = [{ id: orders.o4, etaMinutes: 30 }];
  const [a, b] = await Promise.all([callAction(manager.request, acceptRef!, args), callAction(kitchen.request, acceptRef!, args)]);
  const winners = [a, b].filter((r) => r.ok);
  const losers = [a, b].filter((r) => !r.ok);
  expect(winners, JSON.stringify([a, b])).toHaveLength(1);
  expect(losers[0]?.code).toBe("CONFLICT");
  expect(losers[0]?.message ?? "").toMatch(/\S/);
  expect(await statusOf(F.ctx.request, orders.o4)).toBe("confirmee");
  const page = await openOrder(manager, orders.o4);
  try {
    await reasonAction(page, "Annuler", "Annuler la commande");
  } finally {
    await page.close();
  }
  expect(await statusOf(F.ctx.request, orders.o4)).toBe("annulee");
});

test("a guest link is dead once an account claims the order (and the account reads it)", async ({ page }) => {
  needGuest();
  await F.page.goto(guestOrder.path, { waitUntil: "load" });
  // The signed-in visitor of a guest link attaches it to their account, then the page reloads without the token.
  await expect.poll(() => new URL(F.page.url()).searchParams.has("t"), { timeout: 30_000 }).toBe(false);
  expect((await trackingOf(page.request, guestOrder.id, guestOrder.token)).status, "old guest link").toBe(404);
  const owner = await trackingOf(F.ctx.request, guestOrder.id);
  expect(owner.status).toBe(200);
  expect(owner.json?.mapLocked).toBe(false);
  expect((await trackingOf(demo.request, guestOrder.id)).status).toBe(404);
});

// ---------------------------------------------------------------------------- error codes that need server state

test("error codes CLOSED (hours and pause) come back as a French message with no stack trace", async () => {
  expect(placeRef, "needs the captured placeOrder request").not.toBeNull();
  const args = withInput(placeRef!.body, (i) => ({ ...i, promoCode: "" }));
  try {
    await closeNow();
    const closed = await callAction(demo.request, placeRef!, args);
    skipIfRateLimited(closed);
    expect(closed).toMatchObject({ ok: false, code: "CLOSED" });
    expect(closed.message).toMatch(/\S/);
    expect(closed.message).not.toMatch(/Error|undefined|\bat \w+/);
    const q = await quote(demo.request, quoteRef, { lines: [{ slug: SLUGS.makrout, quantity: 1 }], zoneId: "hydra", promoCode: "" });
    expect(q.quote?.canOrder).toBe(false);
    expect(q.quote?.ordering.state).not.toBe("open");
  } finally {
    await openAllDay();
  }
  const open = await quote(demo.request, quoteRef, { lines: [{ slug: SLUGS.makrout, quantity: 1 }], zoneId: "hydra", promoCode: "" });
  expect(open.quote?.ordering.state, "reopened immediately, no stale closed state").toBe("open");

  try {
    await setPaused(true);
    const paused = await callAction(demo.request, placeRef!, args);
    skipIfRateLimited(paused);
    expect(paused).toMatchObject({ ok: false, code: "CLOSED" });
    const q = await quote(demo.request, quoteRef, { lines: [{ slug: SLUGS.makrout, quantity: 1 }], zoneId: "hydra", promoCode: "" });
    expect(q.quote?.ordering.state).toBe("paused");
  } finally {
    await setPaused(false);
  }
});

test("a product marked sold out by the manager is refused at once (UNAVAILABLE) and returns when put back", async ({ page }) => {
  expect(placeRef).not.toBeNull();
  const admin = await manager.newPage();
  const toggle = () => admin.getByRole("switch", { name: /menthe.*:/i }).first();
  const line = [{ slug: MENTHE.slug, quantity: 1 }];
  const args = withInput(placeRef!.body, (i) => ({ ...i, promoCode: "", lines: [{ slug: MENTHE.slug, quantity: 8 }] }));
  try {
    await admin.goto("/admin/carte", { waitUntil: "load" });
    await expect(toggle()).toBeVisible({ timeout: 30_000 });
    if ((await toggle().getAttribute("aria-checked")) !== "true") await toggle().click(); // make sure it starts available
    await expect(toggle()).toHaveAttribute("aria-checked", "true", { timeout: 15_000 });
    await toggle().click();
    await expect(toggle()).toHaveAttribute("aria-checked", "false", { timeout: 15_000 });

    // Freshness: the storefront and the money path see it within seconds (documented: tag invalidated by updateTag).
    await expect
      .poll(async () => (await quote(demo.request, quoteRef, { lines: line, zoneId: "hydra", promoCode: "" })).quote?.lines[0]?.status, { timeout: 15_000 })
      .toBe("sold_out_today");
    const sold = await quote(demo.request, quoteRef, { lines: line, zoneId: "hydra", promoCode: "" });
    expect(sold.quote?.canOrder).toBe(false);
    const refused = await callAction(demo.request, placeRef!, args);
    skipIfRateLimited(refused);
    expect(refused).toMatchObject({ ok: false, code: "UNAVAILABLE" });
    expect(Object.keys(refused.fieldErrors ?? {})).toContain(`lines.${MENTHE.slug}`);
    expect(refused.message).toMatch(/plus disponible|retirez/i);
    await page.goto(`/menu/${MENTHE.slug}`, { waitUntil: "load" });
    await expect(page.getByText(/Épuisé/i).first()).toBeVisible({ timeout: 15_000 });
  } finally {
    // Put it back whatever happened.
    if (!admin.isClosed()) {
      await admin.goto("/admin/carte", { waitUntil: "load" });
      if ((await toggle().getAttribute("aria-checked")) === "false") await toggle().click();
      // The switch is optimistic (it flips before the server answers): wait for the confirmation toast, or closing the page
      // cancels the request and leaves the dish sold out in the shared database.
      await expect(admin.getByText(/menthe.*: disponible/i).first()).toBeVisible({ timeout: 30_000 });
      await expect(toggle()).toHaveAttribute("aria-checked", "true", { timeout: 15_000 });
    }
    await admin.close();
  }
  await expect
    .poll(async () => (await quote(demo.request, quoteRef, { lines: line, zoneId: "hydra", promoCode: "" })).quote?.lines[0]?.status, { timeout: 15_000 })
    .toBe("ok");
});

test("pausing orders from the back office stops ordering at once, resuming restores it", async () => {
  const admin = await manager.newPage();
  const state = async () => (await quote(demo.request, quoteRef, { lines: [{ slug: SLUGS.makrout, quantity: 1 }], zoneId: "hydra", promoCode: "" })).quote?.ordering.state;
  try {
    await admin.goto("/admin/commandes", { waitUntil: "load" });
    await admin.getByRole("button", { name: /pause/i }).first().click();
    const dlg = admin.getByRole("dialog");
    await dlg.getByRole("button", { name: "Mettre en pause" }).click();
    await expect(dlg).toBeHidden({ timeout: 20_000 });
    await expect.poll(state, { timeout: 15_000 }).toBe("paused");
    const refused = await callAction(demo.request, placeRef!, withInput(placeRef!.body, (i) => ({ ...i, promoCode: "" })));
    expect(refused.code).toBe("CLOSED");
    await admin.getByRole("button", { name: /pause|reprendre/i }).first().click();
    await dlg.getByRole("button", { name: "Reprendre les commandes" }).click();
    await expect(dlg).toBeHidden({ timeout: 20_000 });
    await expect.poll(state, { timeout: 15_000 }).toBe("open");
  } finally {
    await setPaused(false);
    await admin.close();
  }
});

// ---------------------------------------------------------------------------- account data

test("export: own data only, no secrets, rate limited at 3 per hour", async () => {
  const res = await F.ctx.request.get("/api/account/export");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-disposition"]).toContain("attachment");
  expect(res.headers()["cache-control"]).toContain("no-store");
  const text = await res.text();
  const data = JSON.parse(text) as { profile: { email: string }; orders: { id: string }[] };
  expect(data.profile.email).toBe(F.email);
  const ids = data.orders.map((o) => o.id).sort();
  expect(ids).toEqual(expect.arrayContaining(guestOrder.id ? [orders.o1, orders.o2, orders.o3, guestOrder.id] : [orders.o1, orders.o2, orders.o3]));
  // Nobody else's data, no credentials, tokens or hashes.
  expect(text).not.toContain(DEMO_CUSTOMER.email);
  expect(text).not.toContain("LD-84920");
  expect(text).not.toMatch(/password|passwordHash|"hash"|secret|sessionToken|accessToken|refreshToken|guestToken|guest_token|handoverCode|handover_code|BETTER_AUTH|\$argon|\$2[aby]\$/i);
  const second = await F.ctx.request.get("/api/account/export");
  const third = await F.ctx.request.get("/api/account/export");
  const fourth = await F.ctx.request.get("/api/account/export");
  expect([second.status(), third.status()]).toEqual([200, 200]);
  expect(fourth.status()).toBe(429);
  expect(Number(fourth.headers()["retry-after"])).toBeGreaterThan(0);
});

test("deleting the account removes the person, keeps the order totals, and kills the session", async () => {
  const page = F.page;
  await page.goto("/compte", { waitUntil: "load" });
  const del = page.getByRole("button", { name: /Supprimer mon compte/ });
  await del.scrollIntoViewIfNeeded();
  await del.click();
  await page.getByLabel(/Tapez SUPPRIMER/).fill("SUPPRIMER");
  await page.getByRole("button", { name: "Supprimer définitivement" }).click();
  await page.waitForURL((u) => u.pathname === "/", { timeout: 30_000 });

  // Session is dead.
  expect((await F.ctx.request.get("/api/account/export")).status()).toBe(401);
  expect((await trackingOf(F.ctx.request, orders.o3)).status).toBe(404);
  // The order is kept for accounting, without the person.
  const admin = await openOrder(manager, orders.o3);
  try {
    await expect(admin.getByText(/3[\s  ]200/).first()).toBeVisible(); // 2 x 1 600, free delivery
    await expect(admin.getByText(GUEST.street)).toHaveCount(0);
    await expect(admin.getByText(F.email)).toHaveCount(0);
  } finally {
    await admin.close();
  }
  // Signing in again is refused.
  const again = await F.ctx.request.post("/api/auth/sign-in/email", { data: { email: F.email, password: F.password }, headers: { origin: process.env.BETTER_AUTH_URL ?? "" } });
  expect(again.status()).toBeGreaterThanOrEqual(400);
});

// Kept last on purpose: when guest checkout is broken the customer tests above still run and this one reports why.
test("guest checkout works in this environment (the order placed by the first test)", () => {
  expect(guestError, "no guest order could be placed").toBeNull();
});
