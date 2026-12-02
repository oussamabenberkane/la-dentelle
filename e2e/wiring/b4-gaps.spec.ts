import type { BrowserContext } from "@playwright/test";
import { bustCaches } from "../support/cache";
import { asCustomer, asStaff, expect, requireDevServer } from "../support/fixtures";
import { sql, stamp } from "./_sql";
import { learnQuote, quote, quoteSettled, readTotals, seedCart, signUpFresh, test, withSignInRetry, type ActionRef, type QuoteData } from "./_helpers";

/**
 * Remaining B4 gaps (docs/qa/E2E_REPORT.md "Not covered"):
 *   - percent promo rounding: the server FLOORS the discount (`Math.floor(subtotal * percent / 100)`), caps it at the
 *     subtotal, and the checkout shows exactly what the server quotes;
 *   - uploads authorization: `/api/admin/uploads` hands out a token only to the right staff role, for the right folder.
 *
 * (Archived and hidden product pages are covered in backoffice-crud.spec.ts, where the product is created and removed.)
 *
 * Promo codes are inserted with SQL (unique `E2RND-…`) and switched off in `afterAll`; nothing here places an order.
 */

const ORIGIN = process.env.BETTER_AUTH_URL ?? "";
const run = stamp().toUpperCase();

let demo: BrowserContext;
let blobConfigured = true;
let manager: BrowserContext;
let kitchen: BrowserContext;
let courier: BrowserContext;

test.afterAll(async () => {
  await sql(`update promo_codes set active = false, showcase_active = false where code like 'E2RND-%'`).catch(() => undefined);
  await bustCaches("promos:showcase").catch(() => undefined);
  for (const c of [demo, manager, kitchen, courier]) await c?.close();
});

// ---------------------------------------------------------------------------- percent rounding

test.describe("percent promo: the discount is the floor of subtotal x percent / 100, capped at the subtotal", () => {
  test.describe.configure({ mode: "serial" });
  let ref: ActionRef;
  const codes: Record<string, string> = {};

  async function promo(tag: string, kind: "percent" | "fixed" | "free_delivery", value: number, minSubtotal = 0): Promise<string> {
    const code = `E2RND-${run}-${tag}`.slice(0, 24);
    await sql(`insert into promo_codes (code, kind, value, min_subtotal, active, per_customer_limit) values ($1, $2, $3, $4, true, null)`, [code, kind, value, minSubtotal]);
    codes[tag] = code;
    return code;
  }

  const ask = async (lines: { slug: string; quantity: number }[], promoCode: string): Promise<QuoteData> => {
    const r = await quote(demo.request, ref, { lines, zoneId: "hydra", promoCode });
    expect(r.ok, JSON.stringify(r)).toBe(true);
    return r.quote!;
  };

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(240_000);
    requireDevServer(test);
    // A throwaway customer: the promo check is limited to 15 per 10 minutes PER USER, and these quotes would use
    // up the demo customer's share (promo-showcase.spec.ts applies a chip as the demo customer right after).
    demo = (await withSignInRetry(() => signUpFresh(browser, "rnd"))).ctx;
    const page = await (await browser.newContext()).newPage();
    try {
      ref = await learnQuote(page);
    } finally {
      await page.context().close();
    }
    await promo("P15", "percent", 15);
    await promo("P1", "percent", 1);
    await promo("P99", "percent", 99);
    await promo("P33", "percent", 33);
    await promo("P100", "percent", 100);
    await promo("FIX", "fixed", 5000);
    await promo("FREE", "free_delivery", 0);
    await promo("MIN", "percent", 10, 2000);
  });

  // Prices come from the seed: the-menthe-timimoun 250, mhalbi-fleur-oranger 450, kesra-khobz-dar 850, makrout 1600, rechta 2600.
  const CASES: { name: string; lines: { slug: string; quantity: number }[]; tag: string; subtotal: number; discount: number }[] = [
    { name: "15 % of 250 DA is 37.5, floored to 37 (not 38)", lines: [{ slug: "the-menthe-timimoun", quantity: 1 }], tag: "P15", subtotal: 250, discount: 37 },
    { name: "15 % of 450 DA is 67.5, floored to 67", lines: [{ slug: "mhalbi-fleur-oranger", quantity: 1 }], tag: "P15", subtotal: 450, discount: 67 },
    { name: "1 % of 250 DA is 2.5, floored to 2", lines: [{ slug: "the-menthe-timimoun", quantity: 1 }], tag: "P1", subtotal: 250, discount: 2 },
    { name: "99 % of 250 DA is 247.5, floored to 247", lines: [{ slug: "the-menthe-timimoun", quantity: 1 }], tag: "P99", subtotal: 250, discount: 247 },
    { name: "33 % of 850 DA is 280.5, floored to 280", lines: [{ slug: "kesra-khobz-dar", quantity: 1 }], tag: "P33", subtotal: 850, discount: 280 },
    { name: "33 % of 1 600 DA is exactly 528", lines: [{ slug: "makrout-el-louz-dziriettes", quantity: 1 }], tag: "P33", subtotal: 1600, discount: 528 },
    { name: "33 % of 2 x 450 + 250 DA (1 150) is 379.5, floored to 379", lines: [{ slug: "mhalbi-fleur-oranger", quantity: 2 }, { slug: "the-menthe-timimoun", quantity: 1 }], tag: "P33", subtotal: 1150, discount: 379 },
    { name: "100 % takes the whole subtotal (never more)", lines: [{ slug: "the-menthe-timimoun", quantity: 1 }], tag: "P100", subtotal: 250, discount: 250 },
    { name: "a fixed 5 000 DA code is capped at the subtotal", lines: [{ slug: "the-menthe-timimoun", quantity: 1 }], tag: "FIX", subtotal: 250, discount: 250 },
  ];

  for (const c of CASES) {
    test(c.name, async () => {
      const q = await ask(c.lines, codes[c.tag]);
      expect(q.promo, JSON.stringify(q.promo)).toMatchObject({ code: codes[c.tag], status: "applied" });
      expect(q.subtotal).toBe(c.subtotal);
      expect(q.discount).toBe(c.discount);
      // total = subtotal + delivery fee - discount, all integers (dinars have no decimals).
      expect(q.total).toBe(q.subtotal + (q.deliveryFee ?? 0) - q.discount);
      expect(Number.isInteger(q.discount) && Number.isInteger(q.total)).toBe(true);
      expect(q.total).toBeGreaterThanOrEqual(0);
    });
  }

  test("a free-delivery code waives exactly the zone fee below the threshold, and nothing above it", async () => {
    const below = await ask([{ slug: "the-menthe-timimoun", quantity: 1 }], codes.FREE);
    expect(below.promo?.status).toBe("applied");
    expect(below.deliveryFee).toBe(600);
    expect(below.discount).toBe(600);
    expect(below.total).toBe(250);
    const above = await ask([{ slug: "rechta-imperiale", quantity: 2 }], codes.FREE);
    expect(above.deliveryFee, "over the threshold the fee is already 0").toBe(0);
    expect(above.discount).toBe(0);
  });

  test("a code below its minimum subtotal is refused with a French message and no discount", async () => {
    const q = await ask([{ slug: "the-menthe-timimoun", quantity: 1 }], codes.MIN);
    expect(q.discount).toBe(0);
    expect(q.promo?.status).toBe("invalid");
    expect(q.promo?.message).toMatch(/valable dès/);
    const ok = await ask([{ slug: "rechta-imperiale", quantity: 1 }], codes.MIN);
    expect(ok.promo?.status).toBe("applied");
    expect(ok.discount).toBe(260);
  });

  test("the checkout shows the very discount and total the server quotes (floor, not round)", async () => {
    const page = await demo.newPage();
    try {
      await seedCart(page, [{ slug: "the-menthe-timimoun", quantity: 1 }]);
      await page.goto("/commande", { waitUntil: "load" });
      await page.getByLabel("Commune").selectOption({ label: "Hydra / Sidi Yahia" });
      await quoteSettled(page);
      await page.getByRole("button", { name: /J'ai un code promo/ }).first().click();
      await page.getByLabel("Code promo").fill(codes.P15);
      await page.getByRole("button", { name: "Appliquer" }).click();
      await expect.poll(async () => (await readTotals(page)).discount, { timeout: 20_000 }).toBe(37);
      const t = await readTotals(page);
      expect(t).toMatchObject({ subtotal: 250, fee: 600, discount: 37, total: 813 });
    } finally {
      await page.close();
    }
  });
});

// ---------------------------------------------------------------------------- uploads authorization

test.describe("POST /api/admin/uploads: a token only for the right role and folder", () => {
  test.describe.configure({ mode: "serial", timeout: 180_000 });
  test.beforeAll(async ({ browser }) => {
    test.setTimeout(300_000);
    requireDevServer(test);
    demo ??= await withSignInRetry(() => asCustomer(browser));
    manager = await withSignInRetry(() => asStaff(browser, "manager"));
    kitchen = await withSignInRetry(() => asStaff(browser, "kitchen"));
    courier = await withSignInRetry(() => asStaff(browser, "courier"));
    // Without BLOB_READ_WRITE_TOKEN the route answers 503 BEFORE it looks at the caller, so authorization cannot be observed.
    const probe = await manager.request.post("/api/admin/uploads", { data: { type: "blob.generate-client-token", payload: { pathname: "products/e2e.jpg", clientPayload: null, multipart: false } }, headers: { "content-type": "application/json", origin: ORIGIN } });
    blobConfigured = probe.status() !== 503;
  });

  const tokenRequest = (pathname: string) => ({ type: "blob.generate-client-token", payload: { pathname, clientPayload: null, multipart: false } });
  const headers = { "content-type": "application/json", origin: ORIGIN };

  test("signed-out and customer callers get no token (401/403), whatever the folder", async ({ playwright, baseURL }) => {
    test.skip(!blobConfigured, "BLOB_READ_WRITE_TOKEN is not set on the test server: /api/admin/uploads answers 503 before checking the caller, so authorization cannot be observed");
    const anon = await playwright.request.newContext({ baseURL });
    try {
      for (const pathname of ["products/e2e.jpg", "hero/e2e.png"]) {
        for (const [who, ctx] of [["anon", anon], ["customer", demo.request]] as const) {
          const res = await ctx.post("/api/admin/uploads", { data: tokenRequest(pathname), headers });
          expect([401, 403], `${who} ${pathname}`).toContain(res.status());
          const text = await res.text();
          expect(text).not.toMatch(/clientToken/);
          expect(text).not.toMatch(/at \w+ \(|node_modules|BLOB_READ_WRITE_TOKEN|vercel_blob/i);
        }
      }
    } finally {
      await anon.dispose();
    }
  });

  test("kitchen and courier hold neither catalogue:write nor content:write: refused for both folders", async () => {
    test.skip(!blobConfigured, "BLOB_READ_WRITE_TOKEN is not set on the test server: /api/admin/uploads answers 503 before checking the caller, so authorization cannot be observed");
    for (const [who, ctx] of [["kitchen", kitchen], ["courier", courier]] as const) {
      for (const pathname of ["products/e2e.jpg", "hero/e2e.png"]) {
        const res = await ctx.request.post("/api/admin/uploads", { data: tokenRequest(pathname), headers });
        expect(res.status(), `${who} ${pathname}`).toBe(403);
        expect(await res.text()).not.toMatch(/clientToken/);
      }
    }
  });

  test("the manager gets a short-lived client token for products/ and hero/ (nothing is stored in Blob by asking)", async () => {
    test.skip(!blobConfigured, "BLOB_READ_WRITE_TOKEN is not set on the test server: /api/admin/uploads answers 503 before checking the caller, so authorization cannot be observed");
    for (const pathname of ["products/e2e-token-test.jpg", "hero/e2e-token-test.webp"]) {
      const res = await manager.request.post("/api/admin/uploads", { data: tokenRequest(pathname), headers });
      expect(res.status(), pathname).toBe(200);
      expect(res.headers()["cache-control"]).toContain("no-store");
      const body = (await res.json()) as { type?: string; clientToken?: string };
      expect(body.type).toBe("blob.generate-client-token");
      expect(body.clientToken ?? "").toMatch(/\S{20,}/);
    }
  });

  test("hostile file names are refused before any token exists (French message, 400)", async () => {
    test.skip(!blobConfigured, "BLOB_READ_WRITE_TOKEN is not set on the test server: /api/admin/uploads answers 503 before checking the caller, so authorization cannot be observed");
    for (const pathname of ["products/../secret.jpg", "products/e2e.exe", "products/e2e.svg", "other/e2e.jpg", "hero/.png", "products/" + "a".repeat(120) + ".jpg", "/etc/passwd", "products/Espace mal.jpg", "products/e2e.jpg.php"]) {
      const res = await manager.request.post("/api/admin/uploads", { data: tokenRequest(pathname), headers });
      expect(res.status(), pathname).toBe(400);
      const text = await res.text();
      expect(text, pathname).not.toMatch(/clientToken/);
      expect(text).toMatch(/refusé|invalide|Réessayez/);
    }
  });

  test("without a Blob token nobody gets a token and the answer is a clean French 503 (auth not observable then)", async ({ browser, playwright, baseURL }) => {
    test.skip(blobConfigured, "Blob is configured on this server");
    // Own contexts: the shared ones from beforeAll can already be closed when this test runs after another file or worker restart.
    const anon = await playwright.request.newContext({ baseURL });
    const own: BrowserContext[] = [];
    try {
      own.push(await withSignInRetry(() => asCustomer(browser)), await withSignInRetry(() => asStaff(browser, "kitchen")), await withSignInRetry(() => asStaff(browser, "manager")));
      for (const ctx of [anon, ...own.map((c) => c.request)]) {
        const res = await ctx.post("/api/admin/uploads", { data: tokenRequest("products/e2e.jpg"), headers });
        expect(res.status()).toBe(503);
        const text = await res.text();
        expect(text).toMatch(/pas configuré/);
        expect(text).not.toMatch(/clientToken|BLOB_READ_WRITE_TOKEN|at \w+ \(/);
      }
    } finally {
      await anon.dispose();
      for (const c of own) await c.close().catch(() => undefined);
    }
  });

  test("a cross-site request and a malformed body are refused", async ({ playwright, baseURL }) => {
    const res = await manager.request.post("/api/admin/uploads", { data: tokenRequest("products/e2e.jpg"), headers: { ...headers, origin: "https://evil.example" } });
    expect(res.status()).toBe(403);
    const bad = await manager.request.post("/api/admin/uploads", { data: Buffer.from("{pas du json"), headers });
    expect(bad.status()).toBe(400);
    const noType = await manager.request.post("/api/admin/uploads", { data: { payload: {} }, headers });
    expect(noType.status()).toBe(400);
    const anon = await playwright.request.newContext({ baseURL });
    try {
      expect((await anon.get("/api/admin/uploads")).status(), "GET is not an upload route").toBeGreaterThanOrEqual(400);
    } finally {
      await anon.dispose();
    }
  });
});
