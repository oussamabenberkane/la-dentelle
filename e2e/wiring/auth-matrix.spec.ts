import type { APIRequestContext, BrowserContext } from "@playwright/test";
import { DEMO_CUSTOMER, STAFF } from "../support/data";
import { asCustomer, asStaff, expect, requireDevServer } from "../support/fixtures";
import { postSignIn, test, withSignInRetry } from "./_helpers";

/**
 * B4 "Auth matrix": signed-out, customer and each staff role against the storefront entry points and /api/*.
 * Authorization is checked INSIDE each handler (the proxy is only an optimistic redirect), so every call is made
 * directly with the cookies of the role under test. Sign-ins are budgeted (10 per minute per IP): one context per role.
 */

const ORIGIN = process.env.BETTER_AUTH_URL ?? "";
const json = { "content-type": "application/json", origin: ORIGIN };

test.describe.configure({ mode: "serial" });

let customer: BrowserContext;
let manager: BrowserContext;
let kitchen: BrowserContext;
let courier: BrowserContext;
let anon: APIRequestContext;

test.beforeAll(async ({ browser, playwright, baseURL }) => {
  test.setTimeout(300_000); // four sign-ins against a limit shared with the other suites and projects
  requireDevServer(test);
  anon = await playwright.request.newContext({ baseURL });
  customer = await withSignInRetry(() => asCustomer(browser));
  manager = await withSignInRetry(() => asStaff(browser, "manager"));
  kitchen = await withSignInRetry(() => asStaff(browser, "kitchen"));
  courier = await withSignInRetry(() => asStaff(browser, "courier"));
});

test.afterAll(async () => {
  await anon?.dispose();
  for (const c of [customer, manager, kitchen, courier]) await c?.close();
});

type Who = "anon" | "customer" | "manager" | "kitchen" | "courier";
const req = (who: Who): APIRequestContext => ({ anon, customer: customer?.request, manager: manager?.request, kitchen: kitchen?.request, courier: courier?.request })[who];

/** Status codes accepted per role. 401 = not signed in, 403 = signed in without the right. */
async function expectStatus(who: Who, method: "GET" | "POST", url: string, allowed: number[], data?: unknown) {
  const res = method === "GET" ? await req(who).get(url) : await req(who).post(url, { data, headers: json });
  expect(allowed, `${who} ${method} ${url} answered ${res.status()}`).toContain(res.status());
  // Refusals are JSON with a French message and no internals.
  if (res.status() >= 400) {
    const text = await res.text();
    expect(text).not.toMatch(/at \w+ \(|node_modules|\.ts:\d+|ECONNREFUSED|postgres/i);
  }
  return res;
}

test.describe("API routes by role", () => {
  test("GET /api/account/export: signed-in users only, and only their own data", async () => {
    await expectStatus("anon", "GET", "/api/account/export", [401]);
    // A staff member is also a user: the export gives them THEIR account (never a customer's data).
    const res = await expectStatus("manager", "GET", "/api/account/export", [200, 429]);
    if (res.status() === 200) {
      const text = await res.text();
      expect(JSON.parse(text).profile.email).toBe(STAFF.manager);
      expect(text).not.toContain(DEMO_CUSTOMER.email);
    }
  });

  test("GET /api/admin/feed: board roles and courier only", async () => {
    await expectStatus("anon", "GET", "/api/admin/feed", [401]);
    await expectStatus("customer", "GET", "/api/admin/feed", [401, 403]);
    for (const who of ["manager", "kitchen", "courier"] as const) await expectStatus(who, "GET", "/api/admin/feed", [200]);
    // A bad query is a 400, not a crash.
    await expectStatus("manager", "GET", "/api/admin/feed?since=abc", [400]);
  });

  test("the courier feed is scoped to the courier's own orders", async () => {
    const res = await courier.request.get("/api/admin/feed");
    const board = (await res.json()) as { orders: { courier: { id: string } | null }[] };
    const ids = new Set(board.orders.map((o) => o.courier?.id ?? null));
    expect([...ids].every((id) => id !== null)).toBe(true);
    expect(ids.size).toBeLessThanOrEqual(1);
  });

  test("GET /api/admin/exports/*: owner and manager only (exports:read)", async () => {
    await expectStatus("anon", "GET", "/api/admin/exports/orders.csv", [401]);
    await expectStatus("anon", "GET", "/api/admin/exports/customers.csv", [401]);
    for (const who of ["customer", "kitchen", "courier"] as const) {
      await expectStatus(who, "GET", "/api/admin/exports/orders.csv", [401, 403]);
      await expectStatus(who, "GET", "/api/admin/exports/customers.csv", [401, 403]);
    }
    await expectStatus("manager", "GET", "/api/admin/exports/inconnu.csv", [404]);
    await expectStatus("manager", "GET", "/api/admin/exports/orders.csv?from=2026-12-31&to=2026-01-01", [400]);
    // The one real download (limited to 3 per hour per staff member): 200, or 429 when this run is not the first of the hour.
    const res = await expectStatus("manager", "GET", "/api/admin/exports/orders.csv", [200, 429]);
    if (res.status() === 200) {
      expect(res.headers()["content-type"]).toContain("text/csv");
      expect(res.headers()["content-disposition"]).toContain("attachment");
      expect((await res.body()).subarray(0, 3).toString("hex"), "UTF-8 BOM for Excel").toBe("efbbbf");
    }
  });

  test("POST /api/courier/position: assigned couriers only, validated", async () => {
    const body = { orderId: "LD-00001", lat: 36.75, lng: 3.04, accuracy: 10, recordedAt: Date.now() };
    await expectStatus("anon", "POST", "/api/courier/position", [401], body);
    await expectStatus("customer", "POST", "/api/courier/position", [401, 403], body);
    await expectStatus("kitchen", "POST", "/api/courier/position", [401, 403], body);
    // The courier role passes authorization, then the order is not theirs (or does not exist): 409, never 204.
    await expectStatus("courier", "POST", "/api/courier/position", [409], body);
    await expectStatus("courier", "POST", "/api/courier/position", [422], { ...body, lat: 12 });
    await expectStatus("courier", "POST", "/api/courier/position", [422], { ...body, orderId: "pas-une-commande" });
    await expectStatus("courier", "POST", "/api/courier/position", [400], Buffer.from("{pas du json"));
    await expectStatus("courier", "POST", "/api/courier/position", [413], { ...body, pad: "x".repeat(4000) });
  });

  test("GET /api/cron/purge-positions refuses callers without the cron secret", async () => {
    for (const who of ["anon", "customer", "manager"] as const) {
      const res = await expectStatus(who, "GET", "/api/cron/purge-positions", [401, 503]);
      expect(res.status()).not.toBe(200);
    }
    const bad = await anon.get("/api/cron/purge-positions", { headers: { authorization: "Bearer mauvais-secret" } });
    expect([401, 503]).toContain(bad.status());
  });

  test("POST /api/admin/uploads: staff only", async () => {
    const body = { type: "blob.generate-client-token", payload: { pathname: "products/e2e.jpg", clientPayload: null, multipart: false } };
    // 503 = Vercel Blob is not configured in this environment (no token): nothing can be issued either way.
    await expectStatus("anon", "POST", "/api/admin/uploads", [400, 401, 403, 503], body);
    await expectStatus("customer", "POST", "/api/admin/uploads", [400, 401, 403, 503], body);
    await expectStatus("courier", "POST", "/api/admin/uploads", [400, 401, 403, 503], body);
  });

  test("sign-up through the raw Better Auth endpoint is closed (the form's action enforces consent, Turnstile and limits)", async () => {
    const res = await expectStatus("anon", "POST", "/api/auth/sign-up/email", [403], { email: "contournement@example.dz", password: "abcdefg1", name: "X" });
    expect(await res.text()).toContain("ENDPOINT_CLOSED");
  });

  test("a wrong password gives a generic 401 with no account enumeration", async ({ playwright, baseURL }) => {
    test.setTimeout(240_000); // postSignIn waits out the shared sign-in limit
    const ctx = await playwright.request.newContext({ baseURL });
    try {
      const wrong = await postSignIn(ctx, DEMO_CUSTOMER.email, "Mauvais1234");
      const unknown = await postSignIn(ctx, "personne.e2e@example.dz", "Mauvais1234");
      expect(wrong.status()).toBe(401);
      expect(unknown.status()).toBe(401);
      const a = (await wrong.json()) as { message?: string; code?: string };
      const b = (await unknown.json()) as { message?: string; code?: string };
      expect(a.code).toBe(b.code);
      expect(a.message).toBe(b.message);
    } finally {
      await ctx.dispose();
    }
  });

  test("the dev staff sign-in refuses non-dev addresses and unknown dev accounts", async () => {
    // A kept-alive socket can be reset by the dev server between tests: one retry on a network error, never on a status.
    const post = async (email: string, origin = ORIGIN) => {
      for (let i = 0; ; i++) {
        try {
          return await anon.post("/api/auth/dev-staff/sign-in", { data: { email }, headers: { ...json, origin } });
        } catch (e) {
          if (i >= 2 || !/ECONNRESET|socket hang up/i.test(String(e))) throw e;
        }
      }
    };
    expect((await post("gerant@ladentelle.dz")).status()).toBe(403);
    expect((await post("inconnu@dev.local")).status()).toBe(403);
  });
});

test.describe("pages by role", () => {
  test("signed out: /admin and /compte redirect to the matching sign-in with ?next=", async ({ page }) => {
    await page.goto("/admin/commandes");
    await expect(page).toHaveURL(/\/admin\/connexion\?next=%2Fadmin%2Fcommandes/);
    await page.goto("/compte");
    await expect(page).toHaveURL(/\/connexion\?next=%2Fcompte/);
  });

  test("a customer cannot open the back office (no admin content, sent to the staff sign-in)", async () => {
    const page = await customer.newPage();
    try {
      await page.goto("/admin/commandes");
      await expect(page).toHaveURL(/\/admin\/connexion/);
      await expect(page.getByText("Tableau de bord")).toHaveCount(0);
      await page.goto("/admin/reglages");
      await expect(page).toHaveURL(/\/admin\/connexion/);
    } finally {
      await page.close();
    }
  });

  test("kitchen and courier are refused on pages above their role (denied state or redirect, never the data)", async () => {
    test.setTimeout(240_000); // cold dev compiles of /admin/reglages, /admin/promos, /admin/equipe, /admin/journal
    // Warm the heavy routes up with the manager so the checked pages below do not pay the first compile.
    const warm = await manager.newPage();
    try {
      for (const p of ["/admin/reglages", "/admin/promos", "/admin/equipe", "/admin/journal", "/admin/commandes", "/admin/carte"]) await warm.goto(p, { waitUntil: "load", timeout: 120_000 }).catch(() => undefined);
    } finally {
      await warm.close();
    }
    const denied = async (ctx: BrowserContext, path: string) => {
      const page = await ctx.newPage();
      try {
        const res = await page.goto(path);
        expect(res?.status() ?? 200).toBeLessThan(500);
        // Either the French "Accès refusé" state, or a redirect away from the page (it can land after the first response).
        await expect
          .poll(
            async () => {
              if (new URL(page.url()).pathname !== path) return "redirected";
              return (await page.getByText(/Accès refusé/i).first().isVisible().catch(() => false)) ? "denied" : "open";
            },
            { timeout: 45_000, message: `${path} neither redirected nor showed "Accès refusé"` },
          )
          .not.toBe("open");
      } finally {
        await page.close();
      }
    };
    await denied(kitchen, "/admin/reglages");
    await denied(kitchen, "/admin/promos");
    await denied(courier, "/admin/commandes");
    await denied(courier, "/admin/carte");
    await denied(manager, "/admin/equipe"); // owner only (staff:manage)
    await denied(manager, "/admin/journal"); // owner only (audit:read)
  });

  test("a staff account sees only its own account page, never a customer's data", async () => {
    // A staff member is also a user, so /compte shows THEIR account (sign-out, addresses): that is not a leak. What must never
    // appear is another account's data.
    const page = await manager.newPage();
    try {
      await page.goto("/compte");
      await expect(page.getByText(DEMO_CUSTOMER.email)).toHaveCount(0);
      await expect(page.getByText(DEMO_CUSTOMER.fullName)).toHaveCount(0);
      await expect(page.getByText("LD-84920")).toHaveCount(0);
    } finally {
      await page.close();
    }
  });
});

test.describe("IDOR: order ids and tracking links", () => {
  // Seeded demo orders belong to the demo customer (see CLAUDE.md "Demo data").
  const ORDER = "LD-84920";

  test("control: the owner reads their own order, with the handover code only while it is active", async () => {
    const res = await customer.request.get(`/api/orders/${ORDER}/tracking`);
    expect([200, 404], "seeded order missing? run db:seed -- --reset-orders").toContain(res.status());
    test.skip(res.status() === 404, "demo order LD-84920 is not in this database");
    const t = (await res.json()) as { orderId: string; mapLocked: boolean };
    expect(t.orderId).toBe(ORDER);
    expect(t.mapLocked).toBe(false);
    expect(res.headers()["cache-control"]).toContain("no-store");
  });

  test("strangers get the same 404 as for an unknown id (no way to tell them apart)", async () => {
    const unknown = await anon.get("/api/orders/LD-00000/tracking");
    expect(unknown.status()).toBe(404);
    const unknownBody = await unknown.text();
    for (const who of ["anon", "manager", "kitchen", "courier"] as const) {
      const res = await req(who).get(`/api/orders/${ORDER}/tracking`);
      expect(res.status(), who).toBe(404);
      expect(await res.text(), who).toBe(unknownBody);
    }
  });

  test("a wrong, missing or malformed guest token never opens an account order", async () => {
    for (const q of ["", "?t=x", "?t=" + "a".repeat(43), "?t=" + "a".repeat(300), "?t=%00", "?t[]=1"]) {
      const res = await anon.get(`/api/orders/${ORDER}/tracking${q}`);
      expect(res.status(), q).toBe(404);
    }
  });

  test("malformed ids are a 404 (never a 500 and never an echo)", async () => {
    for (const id of ["lol", "LD-1", "LD-123456", "%27%20OR%201%3D1", "..%2F..%2Fetc", "LD-8492O"]) {
      const res = await anon.get(`/api/orders/${id}/tracking`);
      expect(res.status(), id).toBe(404);
      expect(await res.text()).not.toContain(id.replace(/%../g, ""));
    }
  });

  test("the /suivi page does not render someone else's order", async ({ page }) => {
    await page.goto(`/suivi?id=${ORDER}`);
    await expect(page.getByText(DEMO_CUSTOMER.fullName)).toHaveCount(0);
    await expect(page.getByTestId("handover-code")).toHaveCount(0);
    // A way forward is offered instead of a blank page.
    await expect(page.getByRole("link").first()).toBeVisible();
  });

  test("/commande/confirmation does not render an order without its token", async ({ page }) => {
    await page.goto(`/commande/confirmation?id=${ORDER}`);
    await expect(page.getByText(DEMO_CUSTOMER.fullName)).toHaveCount(0);
    await expect(page.getByText(/550 48 92 11|amine.benali/i)).toHaveCount(0);
  });
});

test.describe("cross-site requests (kept last: a failure here must not hide the checks above)", () => {
  test("a form posted from another origin cannot sign a dev staff member in (dev-only endpoint, 404 in production)", async () => {
    test.fail(true, "TODO: /api/auth/dev-staff/sign-in does not check Origin (dev-only; the route is 404 in production builds)");
    const res = await anon.post("/api/auth/dev-staff/sign-in", { data: { email: STAFF.manager }, headers: { ...json, origin: "https://evil.example" } });
    expect(res.status(), "the dev staff sign-in skips Better Auth's origin check").toBeGreaterThanOrEqual(400);
    expect(res.headersArray().filter((h) => h.name.toLowerCase() === "set-cookie")).toHaveLength(0);
  });

  test("the customer sign-in refuses a foreign origin", async ({ playwright, baseURL }) => {
    const ctx = await playwright.request.newContext({ baseURL });
    try {
      const res = await ctx.post("/api/auth/sign-in/email", { data: { email: "inconnu.e2e@example.dz", password: "Mauvais1234" }, headers: { ...json, origin: "https://evil.example" } });
      expect(res.status()).toBe(403);
    } finally {
      await ctx.dispose();
    }
  });
});
