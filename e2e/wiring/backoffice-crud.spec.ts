import type { BrowserContext, Page } from "@playwright/test";
import { SLUGS } from "../support/data";
import { bustCaches } from "../support/cache";
import { openAllDay, setPaused } from "../support/db";
import { asCustomer, asStaff, expect, requireDevServer } from "../support/fixtures";
import { sql, stamp } from "./_sql";
import { callAction, learnAction, learnQuote, quote, quoteSettled, readTotals, seedCart, test, tid, withSignInRetry, type ActionRef, type QuoteData } from "./_helpers";

/**
 * Back-office CRUD as the manager through the real UI, with the DATABASE as witness and the STOREFRONT as proof of
 * freshness (every admin write must show at once: `updateTag`). Roles are checked by replaying the captured Server Actions
 * as kitchen, courier, customer and signed-out callers.
 *
 * Real routes: products live under `/admin/carte` (there is no `/admin/produits`), delivery zones and the free-delivery
 * threshold under `/admin/zones`, hours and pause under `/admin/reglages`, home content under `/admin/contenu`.
 *
 * Everything created here is named `e2e-…` and removed in `afterAll`; everything changed (pause, threshold, hours, hero
 * title) is restored in a `finally`. The shared test server serves one run at a time (lock), so nothing stays changed.
 */

test.describe.configure({ mode: "serial" });
test.setTimeout(240_000);

const run = stamp();
const NOT_FOUND_H1 = /Cette page s'est échappée de la cuisine/;

let manager: BrowserContext;
let kitchen: BrowserContext;
let courier: BrowserContext;
let demo: BrowserContext;
let quoteRef: ActionRef;

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000);
  requireDevServer(test);
  manager = await withSignInRetry(() => asStaff(browser, "manager"));
  kitchen = await withSignInRetry(() => asStaff(browser, "kitchen"));
  courier = await withSignInRetry(() => asStaff(browser, "courier"));
  demo = await withSignInRetry(() => asCustomer(browser));
  const p = await demo.newPage();
  try {
    quoteRef = await learnQuote(p);
  } finally {
    await p.close();
  }
});

const created = { productSlug: "", zoneId: "" };
let originals: { threshold: number; paused: boolean } | null = null;

test.afterAll(async () => {
  try {
    if (created.productSlug) {
      await sql(`delete from product_labels where product_id in (select id from products where slug = $1)`, [created.productSlug]);
      await sql(`delete from products where slug = $1`, [created.productSlug]);
    }
    if (created.zoneId) await sql(`delete from delivery_zones where id = $1`, [created.zoneId]);
    if (originals) await sql(`update settings set free_delivery_threshold = $1 where id = 1`, [originals.threshold]);
    await setPaused(false);
    await openAllDay();
    await bustCaches("catalogue", "zones", "settings", "content:home");
  } finally {
    for (const c of [manager, kitchen, courier, demo]) await c?.close();
  }
});

async function quoteOf(lines: { slug: string; quantity: number }[], zoneId = "hydra", promoCode = ""): Promise<QuoteData> {
  const r = await quote(demo.request, quoteRef, { lines, zoneId, promoCode });
  expect(r.ok, JSON.stringify(r)).toBe(true);
  return r.quote!;
}

/** "1 350 DA" with any of the space characters the formatter may use. */
const priceRe = (n: number) => new RegExp(String(n).replace(/(\d)(?=(\d{3})+$)/g, "$1[\\s\\u00a0\\u202f]?") + "[\\s\\u00a0\\u202f]*DA");

/** The page has one "Enregistrer" per panel (ribbon, slides, sections): the one with unsaved changes is the enabled one. */
const saveButton = (page: Page) => page.getByRole("button", { name: "Enregistrer", exact: true }).and(page.locator(":enabled")).first();

const refused = (r: { ok: boolean; code?: string }) => r.ok === false && ["UNAUTHENTICATED", "FORBIDDEN"].includes(r.code ?? "");

// ============================================================================================ products

test.describe("products (/admin/carte)", () => {
  let upsertRef: (ActionRef & { body: string }) | null = null;
  /** The input the form sent when the dish was created: a COMPLETE valid payload to derive hostile ones from. */
  const captured = (): Record<string, unknown> => (JSON.parse(upsertRef!.body) as Record<string, unknown>[])[0];
  let availabilityRef: ActionRef | null = null;
  let archiveRef: ActionRef | null = null;
  let restoreRef: ActionRef | null = null;
  let id = "";
  const name = `E2E Plat ${run}`;
  const slug = `e2e-plat-${run}`;

  const row = async () =>
    (await sql<{ price: number; availability: string; archived_at: Date | null; sold_out_on: string | null; name: string; category_id: string }>(
      `select price, availability, archived_at, sold_out_on::text as sold_out_on, name, category_id from products where slug = $1`,
      [slug],
    ))[0];
  const need = () => test.skip(!id, "the product was not created");

  /** The storefront page of the product, opened by the demo customer. */
  async function storefront(fn: (page: Page, status: number | null) => Promise<void>) {
    const page = await demo.newPage();
    try {
      const res = await page.goto(`/menu/${slug}`, { waitUntil: "load" });
      await fn(page, res?.status() ?? null);
    } finally {
      await page.close();
    }
  }

  test("create through the form: the dish is in the database and reachable on the storefront (created after the build)", async () => {
    created.productSlug = slug;
    const page = await manager.newPage();
    try {
      await page.goto("/admin/carte/nouveau", { waitUntil: "load" });
      await page.getByLabel("Nom du plat").fill(name);
      await page.getByLabel(/Adresse du plat/).fill(slug);
      await page.getByLabel(/Catégorie/).selectOption({ index: 0 });
      await page.getByLabel("Prix").first().fill("1200");
      upsertRef = await learnAction(page, () => page.getByRole("button", { name: "Créer le plat" }).click(), (b) => b.includes(slug) && b.includes('"price"'));
      // The first request of a cold dev server can take a while: the database row is the witness, the redirect follows.
      await expect.poll(async () => (await sql<{ id: string }>(`select id from products where slug = $1`, [slug]))[0]?.id ?? "", { timeout: 90_000 }).toMatch(/^[0-9a-f-]{36}$/);
      id = (await sql<{ id: string }>(`select id from products where slug = $1`, [slug]))[0].id;
      await expect(page).toHaveURL(new RegExp(`/admin/carte/${id}$`), { timeout: 60_000 });
    } finally {
      await page.close();
    }
    expect(await row()).toMatchObject({ price: 1200, availability: "available", archived_at: null, name });
    await storefront(async (page, status) => {
      expect(status).toBe(200);
      await expect(page.getByRole("heading", { name }).first()).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText(priceRe(1200)).first()).toBeVisible();
    });
    expect((await quoteOf([{ slug, quantity: 1 }])).lines[0]).toMatchObject({ slug, unitPrice: 1200, status: "ok" });
  });

  test("edit the price: the storefront and the server quote follow at once", async () => {
    need();
    const page = await manager.newPage();
    try {
      await page.goto(`/admin/carte/${id}`, { waitUntil: "load" });
      await page.getByLabel("Prix").first().fill("1350");
      await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
      await expect.poll(async () => (await row()).price, { timeout: 20_000 }).toBe(1350);
    } finally {
      await page.close();
    }
    await storefront(async (page) => {
      await expect(page.getByText(priceRe(1350)).first()).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText(priceRe(1200))).toHaveCount(0);
    });
    expect((await quoteOf([{ slug, quantity: 2 }])).subtotal).toBe(2700);
  });

  test("mark sold out, then available: the product page and the quote say so; the kitchen may do it too", async () => {
    need();
    const page = await manager.newPage();
    try {
      await page.goto(`/admin/carte/${id}`, { waitUntil: "load" });
      availabilityRef = await learnAction(page, () => page.getByRole("radio", { name: "Épuisé", exact: true }).click(), (b) => b.includes(id) && b.includes("sold_out_today"));
      await expect.poll(async () => (await row()).availability, { timeout: 20_000 }).toBe("sold_out_today");
      expect((await row()).sold_out_on, "stored as today's Algiers date").toMatch(/^\d{4}-\d{2}-\d{2}/);
    } finally {
      await page.close();
    }
    await storefront(async (page) => {
      await expect(page.getByText("Épuisé aujourd'hui").first()).toBeVisible({ timeout: 30_000 });
    });
    const q = await quoteOf([{ slug, quantity: 1 }]);
    expect(q.lines[0].status).toBe("sold_out_today");
    expect(q.canOrder, "a sold out line blocks the order").toBe(false);
    // Back to available, as the kitchen (catalogue:availability is theirs).
    expect(await callAction(kitchen.request, availabilityRef!, [{ id, availability: "available" }])).toMatchObject({ ok: true });
    expect((await row()).availability).toBe("available");
    expect((await quoteOf([{ slug, quantity: 1 }])).lines[0].status).toBe("ok");
  });

  test("hide: the storefront shows the not-found page, the cart line is flagged, the menu stops listing it; showing it again restores it", async () => {
    need();
    expect(await callAction(manager.request, availabilityRef!, [{ id, availability: "hidden" }])).toMatchObject({ ok: true });
    expect((await row()).availability).toBe("hidden");
    await storefront(async (page) => {
      await expect(page.getByRole("heading", { name: NOT_FOUND_H1 })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText(name)).toHaveCount(0);
    });
    expect((await quoteOf([{ slug, quantity: 1 }])).lines[0].status).toBe("hidden");
    const menu = await demo.newPage();
    try {
      await menu.goto("/menu", { waitUntil: "load" });
      await expect(menu.locator(`a[href="/menu/${slug}"]`)).toHaveCount(0);
    } finally {
      await menu.close();
    }
    expect(await callAction(manager.request, availabilityRef!, [{ id, availability: "available" }])).toMatchObject({ ok: true });
    await storefront(async (page) => {
      await expect(page.getByRole("heading", { name }).first()).toBeVisible({ timeout: 30_000 });
    });
  });

  test("archive through the UI: gone from the storefront and the cart, frozen against edits; restore brings it back", async () => {
    need();
    const page = await manager.newPage();
    try {
      await page.goto(`/admin/carte/${id}`, { waitUntil: "load" });
      await page.getByRole("button", { name: "Archiver ce plat" }).click();
      const dlg = page.getByRole("dialog");
      archiveRef = await learnAction(page, () => dlg.getByRole("button", { name: "Archiver", exact: true }).click(), (b) => b.includes(id));
      await expect.poll(async () => (await row()).archived_at !== null, { timeout: 20_000 }).toBe(true);
      await storefront(async (p) => {
        await expect(p.getByRole("heading", { name: NOT_FOUND_H1 })).toBeVisible({ timeout: 30_000 });
      });
      expect((await quoteOf([{ slug, quantity: 1 }])).lines[0].status).toMatch(/removed|hidden/);
      // An archived dish cannot be edited or have its availability changed behind the UI's back.
      const edit = await callAction(manager.request, upsertRef!, [{ ...captured(), id, price: 5 }]);
      expect(edit).toMatchObject({ ok: false, code: "CONFLICT" });
      expect(await callAction(manager.request, availabilityRef!, [{ id, availability: "sold_out_today" }])).toMatchObject({ ok: false, code: "NOT_FOUND" });
      // Restore through the list of dishes ("Archivés" filter): the editor's own button is disabled, see the next test.
      await page.goto("/admin/carte", { waitUntil: "load" });
      await page.getByRole("radio", { name: /Archivés/ }).click();
      await page.getByRole("button", { name: `Restaurer ${name}` }).click();
      const confirm = page.getByRole("dialog").getByRole("button", { name: "Restaurer", exact: true });
      restoreRef = await learnAction(page, () => confirm.click(), (b) => b.includes(id));
      await expect.poll(async () => (await row()).archived_at, { timeout: 20_000 }).toBeNull();
    } finally {
      await page.close();
    }
    await storefront(async (p, status) => {
      expect(status).toBe(200);
      await expect(p.getByRole("heading", { name }).first()).toBeVisible({ timeout: 30_000 });
    });
  });

  test("the archived dish's editor offers an enabled \"Restaurer ce plat\" button", async () => {
    need();
    expect(await callAction(manager.request, archiveRef!, [id])).toMatchObject({ ok: true });
    const page = await manager.newPage();
    try {
      await page.goto(`/admin/carte/${id}`, { waitUntil: "load" });
      await expect(page.getByRole("button", { name: "Restaurer ce plat" })).toBeEnabled({ timeout: 10_000 });
    } finally {
      expect(await callAction(manager.request, restoreRef!, [id])).toMatchObject({ ok: true });
      await page.close();
    }
  });

  test("a hidden and an archived dish answer HTTP 404 (not only the not-found page); an unknown slug is TODO #18", async () => {
    need();
    await callAction(manager.request, availabilityRef!, [{ id, availability: "hidden" }]);
    try {
      await storefront(async (_page, status) => {
        expect(status, "hidden").toBe(404);
      });
    } finally {
      await callAction(manager.request, availabilityRef!, [{ id, availability: "available" }]);
    }
    expect(await callAction(manager.request, archiveRef!, [id])).toMatchObject({ ok: true });
    try {
      await storefront(async (_page, status) => {
        expect(status, "archived").toBe(404);
      });
    } finally {
      expect(await callAction(manager.request, restoreRef!, [id])).toMatchObject({ ok: true });
    }
    await storefront(async (_page, status) => {
      expect(status, "restored").toBe(200);
    });
  });

  test("invalid input is refused with a French message and a field path; a duplicate slug conflicts", async () => {
    need();
    const base = { ...captured(), slug: `e2e-bad-${run}`, name: "E2E Mauvais", price: 500 };
    const up = (patch: Record<string, unknown>) => callAction(manager.request, upsertRef!, [{ ...base, ...patch }]);
    expect((await up({ price: 0 })).fieldErrors?.price).toMatch(/supérieur à 0/);
    expect((await up({ price: -5 })).ok).toBe(false);
    expect((await up({ price: 12.5 })).ok).toBe(false);
    expect((await up({ name: "A" })).ok).toBe(false);
    expect((await up({ slug: "Pas Un Slug!" })).fieldErrors?.slug).toBeTruthy();
    expect((await up({ categoryId: "categorie-qui-n-existe-pas" })).fieldErrors?.categoryId).toMatch(/n'existe pas/);
    expect((await up({ images: ["https://evil.example/x.jpg"] })).ok, "an image from another host is refused").toBe(false);
    expect((await up({ labelIds: ["label-inconnu"] })).fieldErrors?.labelIds).toMatch(/n'existe plus/);
    const dup = await up({ slug });
    expect(dup).toMatchObject({ ok: false, code: "CONFLICT" });
    expect(dup.fieldErrors?.slug).toMatch(/déjà utilisé/);
    const [n] = await sql<{ n: string }>(`select count(*)::text as n from products where slug = $1`, [base.slug]);
    expect(n.n, "no refused call created a row").toBe("0");
    expect(await callAction(manager.request, availabilityRef!, [{ id, availability: "bogus" }])).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await callAction(manager.request, archiveRef!, ["pas-un-uuid"])).toMatchObject({ ok: false, code: "VALIDATION" });
  });

  test("roles: kitchen may mark sold out but not edit, hide or archive; courier, customer and signed-out can do nothing", async ({ browser }) => {
    need();
    const edit = [{ ...captured(), id, price: 1 }];
    const anon = await browser.newContext();
    try {
      for (const [who, ctx] of [["kitchen", kitchen], ["courier", courier], ["customer", demo], ["anon", anon]] as const) {
        const fake = who === "anon";
        expect(refused(await callAction(ctx.request, upsertRef!, edit, { fakeSessionCookie: fake })), `${who} edited a product`).toBe(true);
        expect(refused(await callAction(ctx.request, archiveRef!, [id], { fakeSessionCookie: fake })), `${who} archived a product`).toBe(true);
        if (who !== "kitchen") {
          expect(refused(await callAction(ctx.request, availabilityRef!, [{ id, availability: "sold_out_today" }], { fakeSessionCookie: fake })), `${who} changed availability`).toBe(true);
        }
      }
    } finally {
      await anon.close();
    }
    expect(await callAction(kitchen.request, availabilityRef!, [{ id, availability: "hidden" }])).toMatchObject({ ok: false, code: "FORBIDDEN" });
    const r = await row();
    expect(r.price).toBe(1350);
    expect(r.availability).toBe("available");
    expect(r.archived_at).toBeNull();
  });

  test("pages: the kitchen gets no editor, the courier is refused everywhere in the back office catalogue; /admin/produits does not exist", async () => {
    const k = await kitchen.newPage();
    try {
      await k.goto("/admin/carte/nouveau", { waitUntil: "load" });
      await expect
        .poll(async () => (await k.getByText(/Accès refusé/i).first().isVisible().catch(() => false)) || new URL(k.url()).pathname !== "/admin/carte/nouveau", { timeout: 15_000 })
        .toBe(true);
      await expect(k.getByLabel("Nom du plat")).toHaveCount(0);
      await k.goto("/admin/carte", { waitUntil: "load" });
      await expect(k.getByRole("link", { name: /Nouveau plat|Ajouter un plat/ })).toHaveCount(0);
    } finally {
      await k.close();
    }
    const c = await courier.newPage();
    try {
      for (const path of ["/admin/carte", "/admin/carte/nouveau", "/admin/zones", "/admin/reglages", "/admin/contenu", "/admin/promos"]) {
        await c.goto(path, { waitUntil: "load" });
        await expect
          .poll(async () => (await c.getByText(/Accès refusé/i).first().isVisible().catch(() => false)) || new URL(c.url()).pathname !== path, { timeout: 15_000, message: `${path} stayed open for the courier` })
          .toBe(true);
      }
      const res = await c.goto("/admin/produits", { waitUntil: "load" });
      expect(res?.status(), "there is no /admin/produits route").toBe(404);
    } finally {
      await c.close();
    }
  });
});

// ============================================================================================ zones and delivery threshold

test.describe("delivery zones and the free-delivery threshold (/admin/zones)", () => {
  let upsertRef: ActionRef | null = null;
  const zoneName = `E2E Zone ${run}`;
  const zoneId = `e2e-zone-${run}`;
  const zoneRow = async () => (await sql<{ fee: number; eta_min: number; eta_max: number; active: boolean }>(`select fee, eta_min, eta_max, active from delivery_zones where id = $1`, [zoneId]))[0];
  const need = () => test.skip(!upsertRef, "the zone was not created");

  /** Checkout of the demo customer with a small cart and the new commune picked. */
  async function checkoutShows(fn: (page: Page) => Promise<void>) {
    const page = await demo.newPage();
    try {
      await seedCart(page, [{ slug: SLUGS.makrout, quantity: 1 }]);
      await page.goto("/commande", { waitUntil: "load" });
      await page.getByLabel("Commune").selectOption({ label: zoneName });
      await quoteSettled(page);
      await fn(page);
    } finally {
      await page.close();
    }
  }

  test("create a commune through the form: it appears in the checkout with its fee and delivery time", async () => {
    created.zoneId = zoneId;
    const page = await manager.newPage();
    try {
      await page.goto("/admin/zones", { waitUntil: "load" });
      await page.getByRole("button", { name: "Ajouter une commune" }).first().click();
      const dlg = page.getByRole("dialog");
      await dlg.getByRole("textbox", { name: /^Commune/ }).fill(zoneName);
      await dlg.getByLabel("Identifiant").fill(zoneId);
      await dlg.getByLabel("Frais de livraison").fill("777");
      await dlg.getByLabel("Délai min").fill("41");
      await dlg.getByLabel("Délai max").fill("52");
      upsertRef = await learnAction(page, () => dlg.getByRole("button", { name: "Enregistrer" }).click(), (b) => b.includes(zoneId));
      await expect(dlg).toBeHidden({ timeout: 30_000 });
    } finally {
      await page.close();
    }
    expect(await zoneRow()).toMatchObject({ fee: 777, eta_min: 41, eta_max: 52, active: true });
    await checkoutShows(async (page) => {
      expect((await readTotals(page)).fee).toBe(777);
      await expect(page.getByText(/41[^\d]+52/).first()).toBeVisible();
    });
  });

  test("edit the fee and the delivery time: the checkout and the server quote follow at once", async () => {
    need();
    const r = await callAction(manager.request, upsertRef!, [{ id: zoneId, name: zoneName, aliases: [], fee: 888, etaMin: 61, etaMax: 75, lat: 36.75, lng: 3.05, active: true }]);
    expect(r).toMatchObject({ ok: true });
    expect(await zoneRow()).toMatchObject({ fee: 888, eta_min: 61, eta_max: 75 });
    expect((await quoteOf([{ slug: SLUGS.makrout, quantity: 1 }], zoneId)).deliveryFee).toBe(888);
    await checkoutShows(async (page) => {
      expect((await readTotals(page)).fee).toBe(888);
      await expect(page.getByText(/61[^\d]+75/).first()).toBeVisible();
    });
  });

  test("an inactive commune disappears from the checkout and cannot be ordered to", async () => {
    need();
    expect(await callAction(manager.request, upsertRef!, [{ id: zoneId, name: zoneName, aliases: [], fee: 888, etaMin: 61, etaMax: 75, lat: 36.75, lng: 3.05, active: false }])).toMatchObject({ ok: true });
    const page = await demo.newPage();
    try {
      await seedCart(page, [{ slug: SLUGS.makrout, quantity: 1 }]);
      await page.goto("/commande", { waitUntil: "load" });
      await expect(page.getByLabel("Commune")).toBeVisible({ timeout: 30_000 });
      await expect(page.getByLabel("Commune").locator("option", { hasText: zoneName })).toHaveCount(0);
    } finally {
      await page.close();
    }
    expect((await quoteOf([{ slug: SLUGS.makrout, quantity: 1 }], zoneId)).canOrder, "an inactive zone cannot be ordered to").toBe(false);
  });

  test("invalid zones are refused with French field errors; the roles below manager cannot write", async ({ browser }) => {
    need();
    const ok = { id: zoneId, name: zoneName, aliases: [], fee: 500, etaMin: 30, etaMax: 40, lat: 36.75, lng: 3.05, active: false };
    const up = (patch: Record<string, unknown>) => callAction(manager.request, upsertRef!, [{ ...ok, ...patch }]);
    expect((await up({ etaMin: 50, etaMax: 40 })).fieldErrors?.etaMax).toMatch(/supérieur ou égal au minimum/);
    expect((await up({ fee: -1 })).ok).toBe(false);
    expect((await up({ fee: 1.5 })).ok).toBe(false);
    expect((await up({ lat: 95 })).ok).toBe(false);
    expect((await up({ lng: 400 })).ok).toBe(false);
    expect((await up({ name: "A" })).ok).toBe(false);
    expect((await up({ id: "Pas Un Slug" })).ok).toBe(false);
    expect((await zoneRow()).fee, "refused calls changed nothing").toBe(888);
    const anon = await browser.newContext();
    try {
      for (const [who, ctx] of [["kitchen", kitchen], ["courier", courier], ["customer", demo], ["anon", anon]] as const) {
        expect(refused(await callAction(ctx.request, upsertRef!, [{ ...ok, fee: 1 }], { fakeSessionCookie: who === "anon" })), `${who} wrote a zone`).toBe(true);
      }
    } finally {
      await anon.close();
    }
    expect((await zoneRow()).fee).toBe(888);
  });

  test("free-delivery threshold: set through the form, the storefront waives or charges the fee accordingly; then it is restored", async () => {
    const [s] = await sql<{ free_delivery_threshold: number }>(`select free_delivery_threshold from settings where id = 1`);
    originals = { threshold: s.free_delivery_threshold, paused: false };
    const page = await manager.newPage();
    try {
      await page.goto("/admin/zones", { waitUntil: "load" });
      const field = page.getByLabel("Seuil de livraison offerte");
      await expect(field).toBeVisible({ timeout: 30_000 });
      // 2 600 DA of rechta is over a threshold of 2 000 (the seeded one is 3 000).
      await field.fill("2000");
      const ref = await learnAction(page, () => page.getByRole("button", { name: "Enregistrer" }).first().click(), (b) => b.includes("freeDeliveryThreshold"));
      await expect.poll(async () => (await sql<{ t: number }>(`select free_delivery_threshold as t from settings where id = 1`))[0].t, { timeout: 20_000 }).toBe(2000);
      const free = await quoteOf([{ slug: SLUGS.rechta, quantity: 1 }]);
      expect(free.freeDeliveryThreshold).toBe(2000);
      expect(free.deliveryFee, "2 600 DA is over a 2 000 DA threshold").toBe(0);
      const co = await demo.newPage();
      try {
        await seedCart(co, [{ slug: SLUGS.rechta, quantity: 1 }]);
        await co.goto("/commande", { waitUntil: "load" });
        await co.getByLabel("Commune").selectOption({ label: "Hydra / Sidi Yahia" });
        await quoteSettled(co);
        await expect(tid(co, "delivery-fee")).toContainText(/OFFERTE/i);
      } finally {
        await co.close();
      }
      // Raise it above the cart: the fee is charged again.
      expect(await callAction(manager.request, ref, [{ freeDeliveryThreshold: 5000 }])).toMatchObject({ ok: true });
      const paid = await quoteOf([{ slug: SLUGS.rechta, quantity: 1 }]);
      expect(paid.freeDeliveryThreshold).toBe(5000);
      expect(paid.deliveryFee).toBe(600);
      // Invalid values and roles.
      expect((await callAction(manager.request, ref, [{ freeDeliveryThreshold: -1 }])).ok).toBe(false);
      expect((await callAction(manager.request, ref, [{ freeDeliveryThreshold: "beaucoup" }])).ok).toBe(false);
      for (const [who, ctx] of [["kitchen", kitchen], ["courier", courier], ["customer", demo]] as const) {
        expect(refused(await callAction(ctx.request, ref, [{ freeDeliveryThreshold: 0 }])), `${who} changed the threshold`).toBe(true);
      }
      expect((await sql<{ t: number }>(`select free_delivery_threshold as t from settings where id = 1`))[0].t).toBe(5000);
    } finally {
      await sql(`update settings set free_delivery_threshold = $1 where id = 1`, [s.free_delivery_threshold]);
      await bustCaches("settings");
      await page.close();
    }
    expect((await quoteOf([{ slug: SLUGS.rechta, quantity: 1 }])).freeDeliveryThreshold, "restored").toBe(s.free_delivery_threshold);
  });
});

// ============================================================================================ settings: pause and hours

test.describe("settings (/admin/reglages)", () => {
  test("pausing orders through the form shows the manager's message at checkout; resuming reopens it", async () => {
    const message = `Pause E2E ${run}`;
    const page = await manager.newPage();
    try {
      await page.goto("/admin/reglages", { waitUntil: "load" });
      await page.getByLabel("Message affiché aux clients").fill(message);
      await page.getByRole("switch", { name: /Commandes ouvertes/ }).click();
      await expect
        .poll(async () => (await sql<{ p: boolean; m: string | null }>(`select ordering_paused as p, pause_message as m from settings where id = 1`))[0], { timeout: 20_000 })
        .toEqual({ p: true, m: message });
      const q = await quoteOf([{ slug: SLUGS.rechta, quantity: 1 }]);
      expect(q.ordering.state).toBe("paused");
      expect(q.canOrder).toBe(false);
      const co = await demo.newPage();
      try {
        await seedCart(co, [{ slug: SLUGS.rechta, quantity: 1 }]);
        await co.goto("/commande", { waitUntil: "load" });
        await co.getByLabel("Commune").selectOption({ label: "Hydra / Sidi Yahia" });
        await expect(co.getByText(message).first()).toBeVisible({ timeout: 30_000 });
        await expect(co.getByRole("button", { name: /Confirmer la commande/ }).first()).toBeDisabled();
      } finally {
        await co.close();
      }
      await page.getByRole("switch", { name: /Commandes en pause/ }).click();
      await expect.poll(async () => (await sql<{ p: boolean }>(`select ordering_paused as p from settings where id = 1`))[0].p, { timeout: 20_000 }).toBe(false);
      expect((await quoteOf([{ slug: SLUGS.rechta, quantity: 1 }])).ordering.state).toBe("open");
    } finally {
      await setPaused(false);
      await sql(`update settings set pause_message = null where id = 1`);
      await bustCaches("settings");
      await page.close();
    }
  });

  test("opening hours: a schedule saved from the back office closes the storefront at once; roles below manager cannot save", async ({ browser }) => {
    const page = await manager.newPage();
    try {
      await page.goto("/admin/reglages", { waitUntil: "load" });
      // Learn saveOpeningHours: add a range to the first day and save, cancelling the request (nothing is written).
      await page.getByRole("button", { name: /Ajouter une plage/ }).first().click();
      const ref = await learnAction(page, () => page.getByRole("button", { name: "Enregistrer" }).last().click(), (b) => b.includes('"weekday"'), { abort: true });
      expect((await callAction(manager.request, ref, [[{ weekday: 1, opens: "10:00", closes: "10:00" }]])).fieldErrors, "opens and closes must differ").toBeTruthy();
      expect((await callAction(manager.request, ref, [[{ weekday: 9, opens: "10:00", closes: "22:00" }]])).ok).toBe(false);
      expect((await callAction(manager.request, ref, [[{ weekday: 1, opens: "25:00", closes: "22:00" }]])).ok).toBe(false);
      const anon = await browser.newContext();
      try {
        for (const [who, ctx] of [["kitchen", kitchen], ["courier", courier], ["customer", demo], ["anon", anon]] as const) {
          expect(refused(await callAction(ctx.request, ref, [[]], { fakeSessionCookie: who === "anon" })), `${who} saved opening hours`).toBe(true);
        }
      } finally {
        await anon.close();
      }
      expect((await quoteOf([{ slug: SLUGS.rechta, quantity: 1 }])).ordering.state, "refused calls left the hours alone").toBe("open");
      try {
        // An empty week means the restaurant is never open.
        expect(await callAction(manager.request, ref, [[]])).toMatchObject({ ok: true });
        const closed = await quoteOf([{ slug: SLUGS.rechta, quantity: 1 }]);
        expect(closed.ordering.state).not.toBe("open");
        expect(closed.canOrder).toBe(false);
        const co = await demo.newPage();
        try {
          await seedCart(co, [{ slug: SLUGS.rechta, quantity: 1 }]);
          await co.goto("/commande", { waitUntil: "load" });
          await co.getByLabel("Commune").selectOption({ label: "Hydra / Sidi Yahia" });
          await expect(co.getByRole("button", { name: /Confirmer la commande/ }).first()).toBeDisabled({ timeout: 30_000 });
        } finally {
          await co.close();
        }
        // Two ranges that cover the whole day re-open it.
        const week = [0, 1, 2, 3, 4, 5, 6].flatMap((weekday) => [
          { weekday, opens: "00:01", closes: "12:00" },
          { weekday, opens: "12:00", closes: "00:00" },
        ]);
        expect(await callAction(manager.request, ref, [week])).toMatchObject({ ok: true });
        await expect.poll(async () => (await quoteOf([{ slug: SLUGS.rechta, quantity: 1 }])).ordering.state, { timeout: 15_000 }).toBe("open");
      } finally {
        await openAllDay();
        await bustCaches("settings");
      }
    } finally {
      await page.close();
    }
  });
});

// ============================================================================================ home content

test.describe("home content (/admin/contenu)", () => {
  test("editing the first hero slide changes the home page at once, and the original text is restored", async () => {
    const [first] = await sql<{ id: string; title: string }>(`select id, title from hero_slides where active order by sort limit 1`);
    test.skip(!first, "no hero slide in this database");
    const changed = `${first.title} E2E${run}`.slice(0, 120);
    const page = await manager.newPage();
    try {
      await page.goto("/admin/contenu", { waitUntil: "load" });
      await page.getByRole("button", { name: "Modifier", exact: true }).first().click();
      const title = page.getByRole("textbox", { name: /^Titre/ }).first();
      await expect(title).toHaveValue(first.title);
      await title.fill(changed);
      await saveButton(page).click();
      await expect.poll(async () => (await sql<{ n: string }>(`select count(*)::text as n from hero_slides where title = $1`, [changed]))[0].n, { timeout: 20_000 }).toBe("1");
      const home = await demo.newPage();
      try {
        await home.goto("/", { waitUntil: "load" });
        await expect(home.getByText(changed).first()).toBeAttached({ timeout: 30_000 });
      } finally {
        await home.close();
      }
    } finally {
      try {
        await page.goto("/admin/contenu", { waitUntil: "load" });
        const open = page.getByRole("button", { name: "Modifier", exact: true }).first();
        if (await open.count()) await open.click();
        const title = page.getByRole("textbox", { name: /^Titre/ }).first();
        if ((await title.inputValue().catch(() => "")) === changed) {
          await title.fill(first.title);
          await saveButton(page).click();
          await page.waitForTimeout(1500);
        }
      } finally {
        await sql(`update hero_slides set title = $1 where title = $2`, [first.title, changed]);
        await bustCaches("content:home");
        await page.close();
      }
    }
    const home = await demo.newPage();
    try {
      await home.goto("/", { waitUntil: "load" });
      await expect(home.getByText(changed)).toHaveCount(0);
    } finally {
      await home.close();
    }
  });

  test("the content actions refuse invalid slides and the roles below manager", async ({ browser }) => {
    const page = await manager.newPage();
    try {
      await page.goto("/admin/contenu", { waitUntil: "load" });
      await page.getByRole("button", { name: "Modifier", exact: true }).first().click();
      const title = page.getByRole("textbox", { name: /^Titre/ }).first();
      await title.fill(`${await title.inputValue()} x`);
      const ref = await learnAction(page, () => saveButton(page).click(), (b) => b.includes('"cta"'), { abort: true });
      const bad = { image: "/images/x.jpg", alt: "", badge: { label: "", tone: "secondary" }, title: "", text: "", cta: { label: "", href: "javascript:alert(1)" }, active: true };
      expect((await callAction(manager.request, ref, [[bad]])).ok).toBe(false);
      expect((await callAction(manager.request, ref, [Array.from({ length: 9 }, () => ({}))])).ok, "more than 8 slides").toBe(false);
      const anon = await browser.newContext();
      try {
        for (const [who, ctx] of [["kitchen", kitchen], ["courier", courier], ["customer", demo], ["anon", anon]] as const) {
          expect(refused(await callAction(ctx.request, ref, [[]], { fakeSessionCookie: who === "anon" })), `${who} saved the hero slides`).toBe(true);
        }
      } finally {
        await anon.close();
      }
      const [n] = await sql<{ n: string }>(`select count(*)::text as n from hero_slides`);
      expect(Number(n.n), "no refused call emptied the carousel").toBeGreaterThan(0);
    } finally {
      await page.close();
    }
  });
});
