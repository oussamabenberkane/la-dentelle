import type { Browser, BrowserContext, Locator, Page } from "@playwright/test";
import { DEMO_CUSTOMER, SLUGS } from "../support/data";
import { bustCaches } from "../support/cache";
import { asCustomer, asStaff, expect, requireDevServer } from "../support/fixtures";
import { sql, stamp } from "./_sql";
import { callAction, learnAction, learnQuote, quote, quoteSettled, readTotals, seedCart, test, tid, withSignInRetry, type ActionRef } from "./_helpers";

/**
 * Promo showcase (owner decision 2026-12-01): a manager puts a public code on the storefront (home banner for guests and
 * customers, highlighted chip at checkout). DISPLAY ONLY: the server still computes every discount.
 *
 * Codes are created through the real back-office UI (and, for the hostile cases, by replaying the captured Server Actions).
 * Every code this file creates starts with `E2EW`; `afterEach` switches all of them off (active=false, showcase off) so the
 * shared database keeps no live banner. Rows are never deleted (orders may reference them).
 */

test.describe.configure({ mode: "serial" });
test.setTimeout(240_000);

const PREFIX = "E2EW";
const run = stamp().toUpperCase();
let n = 0;
const nextCode = (tag: string) => `${PREFIX}-${run}-${tag}${++n}`.slice(0, 24);

let manager: BrowserContext;
let kitchen: BrowserContext;
let courier: BrowserContext;
let demo: BrowserContext;
let amineId = "";

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000);
  requireDevServer(test);
  manager = await withSignInRetry(() => asStaff(browser, "manager"));
  kitchen = await withSignInRetry(() => asStaff(browser, "kitchen"));
  courier = await withSignInRetry(() => asStaff(browser, "courier"));
  demo = await withSignInRetry(() => asCustomer(browser));
  const [u] = await sql<{ id: string }>(`select id from "user" where email = $1`, [DEMO_CUSTOMER.email]);
  amineId = u.id;
  await cleanup();
});

async function cleanup() {
  await sql(`update promo_codes set active = false, showcase_active = false where code like $1`, [`${PREFIX}-%`]);
  await bustCaches("promos:showcase");
}

test.afterEach(async () => {
  await cleanup();
});

test.afterAll(async () => {
  await cleanup().catch(() => undefined);
  for (const c of [manager, kitchen, courier, demo]) await c?.close();
});

// ---------------------------------------------------------------------------- helpers

const banner = (page: Page, code: string): Locator => page.locator(`[data-testid="promo-showcase"][data-code="${code}"]:visible`);
const anyBanner = (page: Page): Locator => page.locator(`[data-testid="promo-showcase"]:visible`);

/** Home as `ctx` (a fresh page each time: the banner is read at request time). */
async function home(ctx: BrowserContext | Browser, fn: (page: Page) => Promise<void>) {
  const c = "contexts" in ctx ? await ctx.newContext() : ctx;
  const page = await c.newPage();
  try {
    await page.goto("/", { waitUntil: "load" });
    await fn(page);
  } finally {
    await page.close();
    if (c !== ctx) await c.close();
  }
}

/** True when the home of a signed-out visitor shows `code` after the page has settled. */
async function guestSees(browser: Browser, code: string): Promise<boolean> {
  let seen = false;
  await home(browser, async (page) => {
    await page.waitForLoadState("networkidle").catch(() => undefined);
    seen = (await banner(page, code).count()) > 0;
  });
  return seen;
}

const showcaseOf = async (code: string) =>
  (await sql<{ showcase_active: boolean; active: boolean; showcase_starts_at: Date | null; showcase_ends_at: Date | null; kind: string; value: number; showcase_title: string | null }>(
    `select showcase_active, active, showcase_starts_at, showcase_ends_at, kind, value, showcase_title from promo_codes where code = $1`,
    [code],
  ))[0];

async function openPromos(page: Page) {
  await page.goto("/admin/promos", { waitUntil: "load" });
  await expect(page.getByRole("heading", { name: "Codes promo" }).first()).toBeVisible({ timeout: 45_000 });
}

/** Creates a public code through the back-office form. */
async function createViaUi(page: Page, code: string, opts: { showcase?: { title?: string; message?: string; start?: string; end?: string }; value?: string } = {}) {
  await openPromos(page);
  await page.getByRole("button", { name: "Créer un code" }).first().click();
  const dlg = page.getByRole("dialog");
  await expect(dlg).toBeVisible();
  await dlg.getByRole("textbox", { name: /^Code/ }).fill(code);
  if (opts.value) await dlg.getByLabel("Pourcentage").fill(opts.value);
  if (opts.showcase) {
    await dlg.getByRole("radio", { name: /Créer et mettre en avant/ }).click();
    if (opts.showcase.title) await dlg.getByTestId("promo-showcase-title-input").fill(opts.showcase.title);
    if (opts.showcase.message) await dlg.getByLabel(/Message/).fill(opts.showcase.message);
    if (opts.showcase.start) await dlg.getByTestId("promo-showcase-start").fill(opts.showcase.start);
    if (opts.showcase.end) await dlg.getByTestId("promo-showcase-end").fill(opts.showcase.end);
  }
  await dlg.getByTestId("promo-form-submit").click();
  await expect(dlg).toBeHidden({ timeout: 30_000 });
  await expect(page.getByTestId(`promo-showcase-cell-${code}`).locator("visible=true").first()).toBeVisible({ timeout: 30_000 });
}

/** `YYYY-MM-DDTHH:mm` in Algiers time (UTC+1, no DST), `deltaMs` from now. */
const algiersInput = (deltaMs: number) => new Date(Date.now() + deltaMs + 3_600_000).toISOString().slice(0, 16);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const cellSwitch = (page: Page, code: string) => page.getByTestId(`promo-showcase-switch-${code}`).locator("visible=true").getByRole("switch");

// ---------------------------------------------------------------------------- creation: only vs showcase

test("\"Créer seulement\" makes a code that exists but is NOT on the home page", async ({ browser }) => {
  const code = nextCode("ONLY");
  const page = await manager.newPage();
  try {
    await createViaUi(page, code);
  } finally {
    await page.close();
  }
  const row = await showcaseOf(code);
  expect(row).toMatchObject({ showcase_active: false, active: true, kind: "percent", value: 10 });
  expect(await guestSees(browser, code), "a code created without showcase must not be announced").toBe(false);
  await home(demo, async (p) => {
    await p.waitForLoadState("networkidle").catch(() => undefined);
    await expect(banner(p, code)).toHaveCount(0);
  });
  // It is still usable by a customer who knows it (and listed as a plain chip, never the highlighted one).
  const co = await demo.newPage();
  try {
    await seedCart(co, [{ slug: SLUGS.rechta, quantity: 1 }]);
    await co.goto("/commande", { waitUntil: "load" });
    await expect(co.locator(`[data-testid="checkout-promo-chip"][data-code="${code}"]:visible`).first()).toBeVisible({ timeout: 30_000 });
    await expect(co.locator(`[data-testid="checkout-promo-chip-showcase"][data-code="${code}"]`)).toHaveCount(0);
  } finally {
    await co.close();
  }
});

test("\"Créer et mettre en avant\" shows the banner to guests and customers, and a highlighted chip at checkout that applies the SERVER discount", async ({ browser }) => {
  const code = nextCode("SHOW");
  const title = `Offre test ${run}`;
  const page = await manager.newPage();
  try {
    await createViaUi(page, code, { showcase: { title, message: "Valable pour vos tests." } });
    // The history table shows the showcase as "En ligne" with its switch on.
    await expect(page.getByTestId(`promo-showcase-cell-${code}`).locator("visible=true").getByText("En ligne")).toBeVisible();
    await expect(cellSwitch(page, code)).toHaveAttribute("aria-checked", "true");
  } finally {
    await page.close();
  }
  expect(await showcaseOf(code)).toMatchObject({ showcase_active: true, showcase_title: title });

  // Guest: banner with title, code, copy button, CTA to the menu and the sign-in line.
  await home(browser, async (p) => {
    const b = banner(p, code);
    await expect(b).toBeVisible({ timeout: 30_000 });
    await expect(b.getByTestId("promo-showcase-title")).toHaveText(title);
    await expect(b.getByTestId("promo-showcase-code")).toHaveText(code);
    await expect(b.getByTestId("promo-showcase-cta")).toHaveAttribute("href", "/menu");
    await expect(b.getByTestId("promo-showcase-copy")).toHaveAccessibleName(`Copier le code ${code}`);
    await expect(b.getByTestId("promo-showcase-signin")).toContainText("Connectez-vous pour l'utiliser");
    await expect(b.getByTestId("promo-showcase-signin").getByRole("link", { name: "Connectez-vous" })).toHaveAttribute("href", /\/connexion\?next=/);
  });

  // Customer: same banner, no sign-in line; the copy button confirms.
  await home(demo, async (p) => {
    const b = banner(p, code);
    await expect(b).toBeVisible({ timeout: 30_000 });
    await expect(b.getByTestId("promo-showcase-signin")).toHaveCount(0);
    await b.getByTestId("promo-showcase-copy").click();
    await expect(b.getByTestId("promo-showcase-copy")).toContainText(/Copié|Copier/);
    await expect(p.getByRole("status").filter({ hasText: /copié|Copie impossible/i }).first()).toBeAttached();
  });

  // Checkout, signed in, with an item: the highlighted chip applies the discount the server computes.
  const co = await demo.newPage();
  try {
    await seedCart(co, [{ slug: SLUGS.rechta, quantity: 1 }]);
    await co.goto("/commande", { waitUntil: "load" });
    await co.getByLabel("Commune").selectOption({ label: "Hydra / Sidi Yahia" });
    await quoteSettled(co);
    const chip = co.locator(`[data-testid="checkout-promo-chip-showcase"][data-code="${code}"]:visible`).first();
    await expect(chip).toBeVisible({ timeout: 30_000 });
    await expect(chip).toContainText(title);
    // Learn quoteCart on a throwaway page (nothing is written), then ask the server what 10 % of 2 600 DA is.
    const ref = await learnQuote(co);
    const server = await quote(demo.request, ref, { lines: [{ slug: SLUGS.rechta, quantity: 1 }], zoneId: "hydra", promoCode: code });
    expect(server.quote?.promo).toMatchObject({ code, status: "applied" });
    expect(server.quote?.discount).toBe(260);
    await seedCart(co, [{ slug: SLUGS.rechta, quantity: 1 }]);
    await co.goto("/commande", { waitUntil: "load" });
    await co.getByLabel("Commune").selectOption({ label: "Hydra / Sidi Yahia" });
    await quoteSettled(co);
    await co.locator(`[data-testid="checkout-promo-chip-showcase"][data-code="${code}"]:visible`).first().click();
    await expect.poll(async () => (await readTotals(co)).discount, { timeout: 20_000 }).toBe(server.quote?.discount);
    const totals = await readTotals(co);
    expect(totals.total, "the displayed total is the server total").toBe(server.quote?.total);
    await expect(tid(co, "discount")).toBeVisible();
  } finally {
    await co.close();
  }
});

// ---------------------------------------------------------------------------- the history switch and "Remettre en avant"

test("the Vitrine switch turns the banner off and on, with an accessible state", async ({ browser }) => {
  const code = nextCode("SW");
  const page = await manager.newPage();
  try {
    await createViaUi(page, code, { showcase: { title: `Switch ${run}` } });
    expect(await guestSees(browser, code)).toBe(true);

    const sw = cellSwitch(page, code);
    await expect(page.getByRole("switch", { name: `Vitrine du code ${code} : activée. Changer` }).locator("visible=true")).toBeVisible();
    await sw.click();
    await expect(page.getByRole("switch", { name: `Vitrine du code ${code} : désactivée. Changer` }).locator("visible=true")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId(`promo-showcase-cell-${code}`).locator("visible=true").getByText("Hors ligne")).toBeVisible();
    expect((await showcaseOf(code)).showcase_active).toBe(false);
    expect(await guestSees(browser, code), "switched off: the banner is gone at once (updateTag)").toBe(false);

    await cellSwitch(page, code).click();
    await expect(page.getByRole("switch", { name: `Vitrine du code ${code} : activée. Changer` }).locator("visible=true")).toBeVisible({ timeout: 20_000 });
    expect((await showcaseOf(code)).showcase_active).toBe(true);
    expect(await guestSees(browser, code), "switched on again").toBe(true);
  } finally {
    await page.close();
  }
});

test("\"Remettre en avant\": French validation errors, a future start is Programmée and hidden, then it goes live", async ({ browser }) => {
  const code = nextCode("RE");
  const page = await manager.newPage();
  try {
    await createViaUi(page, code, { showcase: { title: `Relance ${run}` } });
    await page.getByTestId(`promo-rerun-${code}`).locator("visible=true").click();
    const form = page.getByTestId("promo-rerun-dialog");
    await expect(form).toBeVisible();
    const submit = form.getByTestId("promo-rerun-submit");
    const start = form.getByTestId("promo-rerun-start");
    const end = form.getByTestId("promo-rerun-end");

    // End before start.
    await start.fill(algiersInput(2 * DAY));
    await end.fill(algiersInput(DAY));
    await submit.click();
    await expect(form.getByRole("alert").filter({ hasText: /La fin de la mise en avant doit être postérieure au début/ }).first()).toBeVisible({ timeout: 20_000 });
    // End in the past.
    await start.fill("");
    await end.fill(algiersInput(-DAY));
    await submit.click();
    await expect(form.getByRole("alert").filter({ hasText: /déjà passée/ }).first()).toBeVisible({ timeout: 20_000 });
    // Nothing was written by the two refusals.
    const before = await showcaseOf(code);
    expect(before.showcase_ends_at, "refused re-runs leave the window untouched").toBeNull();

    // A future start: accepted, shown as "Programmée", and NOT on the home yet.
    await start.fill(algiersInput(DAY));
    await end.fill(algiersInput(3 * DAY));
    await submit.click();
    await expect(page.getByTestId("promo-rerun-dialog")).toBeHidden({ timeout: 30_000 });
    const cell = page.getByTestId(`promo-showcase-cell-${code}`).locator("visible=true");
    await expect(cell.getByText("Programmée")).toBeVisible({ timeout: 20_000 });
    const scheduled = await showcaseOf(code);
    expect(scheduled.showcase_active).toBe(true);
    expect(scheduled.showcase_starts_at && scheduled.showcase_starts_at.getTime() > Date.now()).toBe(true);
    expect(await guestSees(browser, code), "a showcase that starts tomorrow is hidden today").toBe(false);

    // Start now (empty), end in 2 days: live again.
    await page.getByTestId(`promo-rerun-${code}`).locator("visible=true").click();
    await page.getByTestId("promo-rerun-start").fill("");
    await page.getByTestId("promo-rerun-end").fill(algiersInput(2 * DAY));
    await page.getByTestId("promo-rerun-submit").click();
    await expect(page.getByTestId("promo-rerun-dialog")).toBeHidden({ timeout: 30_000 });
    await expect(cell.getByText("En ligne")).toBeVisible({ timeout: 20_000 });
    expect(await guestSees(browser, code)).toBe(true);
  } finally {
    await page.close();
  }
});

test("an ended showcase window asks for new dates instead of switching on", async () => {
  const code = nextCode("END");
  const page = await manager.newPage();
  try {
    await createViaUi(page, code);
    await sql(`update promo_codes set showcase_active = true, showcase_starts_at = now() - interval '3 days', showcase_ends_at = now() - interval '1 day' where code = $1`, [code]);
    await bustCaches("promos:showcase");
    await openPromos(page);
    await expect(page.getByTestId(`promo-showcase-cell-${code}`).locator("visible=true").getByText("Terminée")).toBeVisible();
    // Turning an ended window "on" opens the re-run dialog (new dates) rather than failing silently.
    await cellSwitch(page, code).click(); // currently on (ended): this turns it off
    await expect(page.getByRole("switch", { name: `Vitrine du code ${code} : désactivée. Changer` }).locator("visible=true")).toBeVisible({ timeout: 20_000 });
    await cellSwitch(page, code).click();
    await expect(page.getByTestId("promo-rerun-dialog")).toBeVisible({ timeout: 10_000 });
  } finally {
    await page.close();
  }
});

// ---------------------------------------------------------------------------- who sees what

test("hidden cases: expired, exhausted, not started, switched off, disabled", async ({ browser }) => {
  const mk = async (tag: string, extra: string) => {
    const code = nextCode(tag);
    await sql(`insert into promo_codes (code, kind, value, min_subtotal, active, showcase_active, showcase_title) values ($1, 'fixed', 200, 0, true, true, $2)`, [code, `Titre ${tag}`]);
    if (extra) await sql(`update promo_codes set ${extra} where code = $1`, [code]);
    return code;
  };
  const expired = await mk("EXP", `ends_at = now() - interval '1 hour', starts_at = now() - interval '2 days'`);
  const future = await mk("FUT", `starts_at = now() + interval '1 day'`);
  const off = await mk("OFF", `showcase_active = false`);
  const disabled = await mk("DIS", `active = false`);
  const exhausted = await mk("EXH", `max_redemptions = 1`);
  const [order] = await sql<{ id: string }>(`select o.id from orders o where not exists (select 1 from promo_redemptions r where r.order_id = o.id) order by o.created_at limit 1`);
  test.skip(!order, "no order without a redemption to attach a redemption to");
  const [exRow] = await sql<{ id: string }>(`select id from promo_codes where code = $1`, [exhausted]);
  await sql(`insert into promo_redemptions (promo_code_id, user_id, order_id, discount) values ($1, null, $2, 1)`, [exRow.id, order.id]);
  const visible = await mk("OK", "");
  try {
    await bustCaches("promos:showcase");
    await home(browser, async (p) => {
      await expect(banner(p, visible)).toBeVisible({ timeout: 30_000 });
    });
    for (const [label, code] of [["expired", expired], ["not started", future], ["switched off", off], ["disabled", disabled], ["exhausted", exhausted]] as const) {
      // Only one banner shows (the newest), so hide the visible one to check each hidden code on its own.
      await sql(`update promo_codes set showcase_active = false where code = $1`, [visible]);
      await bustCaches("promos:showcase");
      expect(await guestSees(browser, code), `${label} code must not be on the home page`).toBe(false);
      await home(browser, async (p) => expect(await anyBanner(p).count(), `${label}: no banner at all`).toBe(0));
      await sql(`update promo_codes set showcase_active = true where code = $1`, [visible]);
    }
  } finally {
    await sql(`delete from promo_redemptions where promo_code_id = $1`, [exRow.id]);
  }
});

test("a personal code (owner = Amine) is shown to Amine only", async ({ browser }) => {
  const code = nextCode("PERS");
  await sql(`insert into promo_codes (code, kind, value, min_subtotal, active, owner_user_id, showcase_active, showcase_title) values ($1, 'fixed', 300, 0, true, $2, true, 'Pour Amine')`, [code, amineId]);
  await bustCaches("promos:showcase");
  await home(demo, async (p) => {
    await expect(banner(p, code)).toBeVisible({ timeout: 30_000 });
    await expect(p.getByTestId("promo-showcase-title").locator("visible=true").first()).toHaveText("Pour Amine");
    await expect(p.getByText("Pour vous").first()).toBeVisible();
  });
  expect(await guestSees(browser, code), "guests never see a personal code").toBe(false);
  await home(manager, async (p) => {
    await p.waitForLoadState("networkidle").catch(() => undefined);
    await expect(banner(p, code), "another account never sees it").toHaveCount(0);
  });
  // Used up by its owner: the banner disappears for them (per-customer limit reached).
  await sql(`update promo_codes set per_customer_limit = 1 where code = $1`, [code]);
  const [order] = await sql<{ id: string }>(`select o.id from orders o where not exists (select 1 from promo_redemptions r where r.order_id = o.id) order by o.created_at limit 1`);
  if (order) {
    const [row] = await sql<{ id: string }>(`select id from promo_codes where code = $1`, [code]);
    await sql(`insert into promo_redemptions (promo_code_id, user_id, order_id, discount) values ($1, $2, $3, 1)`, [row.id, amineId, order.id]);
    try {
      await bustCaches("promos:showcase");
      await home(demo, async (p) => {
        await p.waitForLoadState("networkidle").catch(() => undefined);
        await expect(banner(p, code), "a code the customer used up is not announced to them").toHaveCount(0);
      });
    } finally {
      await sql(`delete from promo_redemptions where promo_code_id = $1`, [row.id]);
    }
  }
});

test("with several showcased codes the home shows ONE banner: the most recently showcased", async ({ browser }) => {
  const older = nextCode("OLD");
  const newer = nextCode("NEW");
  await sql(`insert into promo_codes (code, kind, value, active, showcase_active, showcase_starts_at, showcase_title) values ($1, 'percent', 5, true, true, now() - interval '2 hours', 'Ancienne')`, [older]);
  await sql(`insert into promo_codes (code, kind, value, active, showcase_active, showcase_starts_at, showcase_title) values ($1, 'percent', 5, true, true, now() - interval '1 hour', 'Récente')`, [newer]);
  await bustCaches("promos:showcase");
  await home(browser, async (p) => {
    await expect(banner(p, newer)).toBeVisible({ timeout: 30_000 });
    await expect(anyBanner(p)).toHaveCount(1);
    await expect(banner(p, older)).toHaveCount(0);
  });
});

// ---------------------------------------------------------------------------- server side

test.describe("server side: who may call the promo actions, and what they refuse", () => {
  let showcaseRef: (ActionRef & { body: string }) | null = null;
  let upsertRef: (ActionRef & { body: string }) | null = null;
  const target = { id: "", code: "" };

  test("learn setPromoShowcase and upsertPromo from the real UI (requests cancelled, nothing written)", async () => {
    target.code = nextCode("SRV");
    await sql(`insert into promo_codes (code, kind, value, active, showcase_active) values ($1, 'percent', 10, true, false)`, [target.code]);
    target.id = (await sql<{ id: string }>(`select id from promo_codes where code = $1`, [target.code]))[0].id;
    const page = await manager.newPage();
    try {
      await openPromos(page);
      await page.getByTestId(`promo-rerun-${target.code}`).locator("visible=true").click();
      await page.getByTestId("promo-rerun-end").fill(algiersInput(2 * DAY));
      showcaseRef = await learnAction(page, () => page.getByTestId("promo-rerun-submit").click(), (b) => b.includes(target.id) && b.includes('"active"'), { abort: true });
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: `Modifier le code ${target.code}` }).locator("visible=true").click();
      const dlg = page.getByRole("dialog");
      await expect(dlg).toBeVisible();
      upsertRef = await learnAction(page, () => dlg.getByTestId("promo-form-submit").click(), (b) => b.includes(target.code) && b.includes('"kind"'), { abort: true });
    } finally {
      await page.close();
    }
    expect(showcaseRef).not.toBeNull();
    expect(upsertRef).not.toBeNull();
    expect((await showcaseOf(target.code)).showcase_active).toBe(false);
  });

  test("kitchen, courier, customer and signed-out callers are refused and nothing changes", async ({ browser }) => {
    expect(showcaseRef && upsertRef).toBeTruthy();
    const anon = await browser.newContext();
    try {
      const attempts: [string, ActionRef, unknown[]][] = [
        ["setPromoShowcase", showcaseRef!, [{ id: target.id, active: true, endsAt: Date.now() + 2 * DAY }]],
        ["upsertPromo", upsertRef!, [{ id: target.id, code: target.code, kind: "percent", value: 90, minSubtotal: 0, active: true, showcase: { title: "Pirate" } }]],
      ];
      for (const [fn, ref, args] of attempts) {
        for (const [who, ctx] of [["kitchen", kitchen], ["courier", courier], ["customer", demo], ["anon", anon]] as const) {
          const r = await callAction(ctx.request, ref, args, { fakeSessionCookie: who === "anon" });
          expect(r.ok, `${who} called ${fn}`).toBe(false);
          expect(["UNAUTHENTICATED", "FORBIDDEN"], `${who} ${fn}`).toContain(r.code);
          expect(r.message ?? "").toMatch(/\S/);
        }
      }
    } finally {
      await anon.close();
    }
    const row = await showcaseOf(target.code);
    expect(row.showcase_active, "a refused call changed nothing").toBe(false);
    expect(row.value).toBe(10);
  });

  test("invalid input is refused with a French message and a field path", async () => {
    const set = (input: Record<string, unknown>) => callAction(manager.request, showcaseRef!, [input]);
    const up = (input: Record<string, unknown>) => callAction(manager.request, upsertRef!, [input]);
    const base = { code: nextCode("BAD"), kind: "percent", value: 10, minSubtotal: 0, active: true };

    expect(await set({ id: "pas-un-uuid", active: true })).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await set({ id: "00000000-0000-4000-8000-000000000000", active: true })).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(await set({ id: target.id, active: "oui" })).toMatchObject({ ok: false, code: "VALIDATION" });
    const order = await set({ id: target.id, active: true, startsAt: Date.now() + 3 * DAY, endsAt: Date.now() + DAY });
    expect(order).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(order.fieldErrors?.endsAt).toMatch(/postérieure au début/);
    const past = await set({ id: target.id, active: true, endsAt: Date.now() - DAY });
    expect(past).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(past.message).toMatch(/déjà passée/);
    const longTitle = await set({ id: target.id, active: false, title: "x".repeat(81) });
    expect(longTitle).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(longTitle.fieldErrors?.title).toMatch(/80 caractères/);
    expect((await set({ id: target.id, active: false, message: "y".repeat(161) })).fieldErrors?.message).toMatch(/160 caractères/);

    expect((await up({ ...base, value: 150 })).fieldErrors?.value).toMatch(/entre 1 et 100/);
    expect((await up({ ...base, value: 0 })).fieldErrors?.value).toMatch(/entre 1 et 100/);
    expect((await up({ ...base, kind: "fixed", value: 0 })).fieldErrors?.value).toMatch(/montant/i);
    expect((await up({ ...base, code: "a b" })).fieldErrors?.code).toMatch(/Code promo invalide/);
    expect((await up({ ...base, code: "AB" })).fieldErrors?.code).toMatch(/Code promo invalide/);
    expect((await up({ ...base, kind: "bogus" })).ok).toBe(false);
    expect((await up({ ...base, startsAt: Date.now() + DAY, endsAt: Date.now() })).fieldErrors?.endsAt).toMatch(/postérieure au début/);
    expect((await up({ ...base, showcase: { startsAt: Date.now() + DAY, endsAt: Date.now() } })).ok).toBe(false);
    expect((await up({ ...base, showcase: { endsAt: Date.now() - DAY } })).message).toMatch(/déjà passée/);
    expect((await up({ ...base, maxRedemptions: 0 })).ok).toBe(false);
    // A duplicate code is a CONFLICT with a field error, not a crash.
    const dup = await up({ code: target.code, kind: "percent", value: 10, minSubtotal: 0, active: true });
    expect(dup).toMatchObject({ ok: false, code: "CONFLICT" });
    expect(dup.fieldErrors?.code).toMatch(/existe déjà/);
    // None of the refusals created a row.
    const [count] = await sql<{ n: string }>(`select count(*)::text as n from promo_codes where code = $1`, [base.code]);
    expect(count.n).toBe("0");
  });

  test("a personal code cannot be edited from the back office", async () => {
    const code = nextCode("PEDIT");
    await sql(`insert into promo_codes (code, kind, value, active, owner_user_id) values ($1, 'fixed', 100, true, $2)`, [code, amineId]);
    const [row] = await sql<{ id: string }>(`select id from promo_codes where code = $1`, [code]);
    const r = await callAction(manager.request, upsertRef!, [{ id: row.id, code, kind: "fixed", value: 9999, minSubtotal: 0, active: true }]);
    expect(r).toMatchObject({ ok: false, code: "CONFLICT" });
    expect((await showcaseOf(code)).value).toBe(100);
  });

  test("the manager can switch a showcase on and off through the action; the audit log records it", async () => {
    const on = await callAction(manager.request, showcaseRef!, [{ id: target.id, active: true, endsAt: Date.now() + 2 * DAY, title: "Via action" }]);
    expect(on).toMatchObject({ ok: true });
    expect(await showcaseOf(target.code)).toMatchObject({ showcase_active: true, showcase_title: "Via action" });
    const off = await callAction(manager.request, showcaseRef!, [{ id: target.id, active: false }]);
    expect(off).toMatchObject({ ok: true });
    expect((await showcaseOf(target.code)).showcase_active).toBe(false);
    const audit = await sql<{ action: string }>(`select action from audit_log where entity = 'promo' and entity_id = $1 order by at desc limit 2`, [target.id]);
    expect(audit.map((r) => r.action)).toEqual(["promo.showcase_off", "promo.showcase_rerun"]);
  });
});
