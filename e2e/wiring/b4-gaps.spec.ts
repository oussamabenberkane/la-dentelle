import type { BrowserContext } from "@playwright/test";
import { asCustomer, asStaff, expect, requireDevServer } from "../support/fixtures";
import { test, withSignInRetry } from "./_helpers";

/**
 * Remaining B4 gaps (docs/qa/E2E_REPORT.md "Not covered"):
 *   - uploads authorization: `/api/admin/uploads` hands out a token only to the right staff role, for the right folder.
 *
 * (Archived and hidden product pages are covered in backoffice-crud.spec.ts, where the product is created and removed.)
 */

const ORIGIN = process.env.BETTER_AUTH_URL ?? "";

let demo: BrowserContext;
let blobConfigured = true;
let manager: BrowserContext;
let kitchen: BrowserContext;
let courier: BrowserContext;

test.afterAll(async () => {
  for (const c of [demo, manager, kitchen, courier]) await c?.close();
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
