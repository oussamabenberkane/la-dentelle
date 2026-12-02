import fs from "node:fs";
import path from "node:path";
import { DEMO_CUSTOMER, STAFF } from "../support/data";
import { loadTestEnv } from "../support/env";
import { expect } from "../support/fixtures";
import { postSignIn, test } from "./_helpers";

/**
 * B4 "Headers and secrets": baseline security headers, session cookie flags, no secret in the client bundle,
 * the dev staff sign-in closed in production mode, and no stack trace or blank page on hostile URLs.
 */

const DEV = process.env.E2E_DEV === "1";
const ORIGIN = process.env.BETTER_AUTH_URL ?? "";

const EXPECTED_HEADERS: Record<string, RegExp> = {
  "x-content-type-options": /^nosniff$/i,
  "x-frame-options": /^DENY$/i,
  "referrer-policy": /strict-origin-when-cross-origin/i,
  "permissions-policy": /camera=\(\)/,
};

test.describe("security headers", () => {
  for (const url of ["/", "/menu", "/panier", "/connexion", "/admin/connexion", "/api/orders/LD-00000/tracking", "/api/admin/feed", "/ressource-inexistante"]) {
    test(`${url}`, async ({ request }) => {
      const res = await request.get(url);
      for (const [name, re] of Object.entries(EXPECTED_HEADERS)) {
        expect(res.headers()[name], `${url}: ${name}`).toMatch(re);
      }
      // Geolocation is for the courier screen only: the storefront policy never opens camera, microphone or payment.
      expect(res.headers()["permissions-policy"]).toMatch(/geolocation=\(self\)/);
    });
  }

  test("personal and live API answers are never cacheable", async ({ request }) => {
    for (const url of ["/api/orders/LD-00000/tracking", "/api/account/export", "/api/admin/feed"]) {
      const res = await request.get(url);
      expect(res.headers()["cache-control"], url).toMatch(/no-store/);
    }
  });

  test("X-Powered-By does not advertise the framework (informational: reported, not required)", async ({ request }) => {
    const res = await request.get("/");
    if (res.headers()["x-powered-by"]) test.info().annotations.push({ type: "info", description: `x-powered-by: ${res.headers()["x-powered-by"]}` });
  });
});

test.describe("session cookies", () => {
  test("sign-in sets an HttpOnly, SameSite session cookie (Secure over https); scripts cannot read it", async ({ playwright, browser, baseURL }) => {
    test.setTimeout(180_000); // postSignIn waits out the shared sign-in limit
    const ctx = await playwright.request.newContext({ baseURL });
    try {
      const res = await postSignIn(ctx, DEMO_CUSTOMER.email, DEMO_CUSTOMER.password);
      expect(res.status()).toBe(200);
      const cookies = res.headersArray().filter((h) => h.name.toLowerCase() === "set-cookie").map((h) => h.value);
      const session = cookies.find((c) => /session/i.test(c.split("=")[0]));
      expect(session, "a session cookie is set").toBeDefined();
      expect(session).toMatch(/HttpOnly/i);
      expect(session).toMatch(/SameSite=(Lax|Strict)/i);
      expect(session).toMatch(/Path=\//i);
      if (/^https:/.test(baseURL ?? "")) expect(session).toMatch(/;\s*Secure/i);
      // No cookie carries the user's data in clear.
      for (const c of cookies) expect(c).not.toContain(DEMO_CUSTOMER.email);
      // The response body never echoes the password hash or the raw token fields of other tables.
      const body = await res.text();
      expect(body).not.toMatch(/password|hash/i);
      // The same session in a real page: scripts cannot read it (HttpOnly).
      const state = await ctx.storageState();
      const page = await (await browser.newContext({ storageState: state })).newPage();
      await page.goto("/compte", { waitUntil: "load" });
      expect(await page.evaluate(() => document.cookie)).not.toMatch(/session/i);
      await page.context().close();
    } finally {
      await ctx.dispose();
    }
  });
});

test.describe("dev staff sign-in", () => {
  test("is closed (404) on a production build", async ({ request }) => {
    test.skip(DEV, "the dev server (E2E_DEV=1) deliberately enables the dev staff sign-in; this guard is only meaningful against `next start`");
    const res = await request.post("/api/auth/dev-staff/sign-in", { data: { email: STAFF.manager }, headers: { "content-type": "application/json", origin: ORIGIN } });
    expect(res.status()).toBe(404);
    // And it sets no cookie.
    expect(res.headersArray().filter((h) => h.name.toLowerCase() === "set-cookie")).toHaveLength(0);
  });
});

test.describe("secrets", () => {
  test("no server secret appears in the client bundle or in the served HTML", async ({ request }) => {
    const env = loadTestEnv().vars;
    const secrets = Object.entries(env)
      .filter(([k, v]) => !k.startsWith("NEXT_PUBLIC_") && /SECRET|PASSWORD|TOKEN|DATABASE_URL|API_KEY|PRIVATE/i.test(k) && v.length >= 12)
      // Cloudflare's published always-pass / always-fail test secrets are public by design.
      .filter(([, v]) => !/^[123]x0{10,}/.test(v))
      .map(([k, v]) => ({ k, v }));
    expect(secrets.length, "the test env defines secrets to look for").toBeGreaterThan(0);

    const dirs = [".next/static", ".next/dev/static"].map((d) => path.resolve(__dirname, "..", "..", d)).filter((d) => fs.existsSync(d));
    test.skip(dirs.length === 0, "no .next/static output to scan (no build or dev compile on this machine)");
    const hits: string[] = [];
    let scanned = 0;
    const scan = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) scan(p);
        else if (/\.(js|css|html|json|map|txt)$/.test(e.name)) {
          if (fs.statSync(p).size > 8_000_000) continue;
          scanned++;
          const text = fs.readFileSync(p, "utf8");
          for (const s of secrets) if (text.includes(s.v)) hits.push(`${s.k} in ${path.relative(process.cwd(), p)}`);
        }
      }
    };
    for (const d of dirs) scan(d);
    expect(scanned).toBeGreaterThan(0);
    expect(hits).toEqual([]);

    for (const url of ["/", "/menu", "/connexion"]) {
      const html = await (await request.get(url)).text();
      for (const s of secrets) expect(html.includes(s.v), `${s.k} leaked in the HTML of ${url}`).toBe(false);
    }
  });
});

test.describe("hostile URLs: a French page or a clean refusal, never a stack trace or a blank page", () => {
  const STACK = /at [\w.<>$]+ \(|node_modules|\.tsx?:\d+|ECONNREFUSED|PostgresError|drizzle|Unhandled Runtime Error|Application error: a (server|client)-side exception/i;
  const urls = ["/suivi?id=%00", "/suivi?id[]=1&t[]=2", "/suivi?id=LD-84920&t=%ff%fe", "/commande/confirmation?id=<script>alert(1)</script>", "/menu/%00", "/menu/..%2f..%2fetc%2fpasswd", "/menu/" + "a".repeat(3000), "/compte/commandes/%27%20OR%201%3D1"];
  for (const url of urls) {
    test(url.slice(0, 70), async ({ page, issues }) => {
      issues.ignoreHttp(/./); // hostile URLs may legitimately answer 4xx (and the browser then logs the failed load)
      const res = await page.goto(url, { waitUntil: "load" });
      expect(res?.status() ?? 0).toBeLessThan(500);
      // A 404 document is hydrated by React before its text appears (the dev error shell starts empty): give it a few seconds.
      await expect.poll(async () => (await page.locator("body").innerText()).trim().length, { timeout: 15_000, message: "blank page" }).toBeGreaterThan(20);
      const text = await page.locator("body").innerText();
      expect(text).not.toMatch(STACK);
      // Never an echo of the injected markup.
      expect(await page.locator("script", { hasText: "alert(1)" }).count()).toBe(0);
      // A way forward is offered.
      await expect(page.getByRole("link").first()).toBeVisible();
      // The browser logs a failed load for every 4xx document; that is the refusal, not a defect.
      issues.console = issues.console.filter((m) => !/Failed to load resource: the server responded with a status of 4\d\d/.test(m));
    });
  }

  test("an unknown API route answers a clean 404 without internals", async ({ request }) => {
    const res = await request.get("/api/n-existe-pas");
    expect(res.status()).toBe(404);
    // The body is the French 404 page (HTML), whose scripts mention bundler paths: only a real stack frame is a leak.
    expect(await res.text()).not.toMatch(/at [\w.<>$]+ \([^)]*:\d+:\d+\)|PostgresError|Unhandled Runtime Error/);
  });

  test("#18: an unknown product answers HTTP 404 (not a 200 soft 404)", async ({ page, issues }) => {
    // Fixed on the dev server. Known limit: a PRODUCTION build still streams HTTP 200 for it (Cache Components commits the status early);
    // this suite only runs on `next dev`, so it cannot observe that.
    issues.ignoreHttp(/./);
    const res = await page.goto("/menu/plat-inexistant-xyz", { waitUntil: "load" });
    expect(res?.status()).toBe(404);
    issues.console = issues.console.filter((m) => !/Failed to load resource: the server responded with a status of 404/.test(m));
  });
});
