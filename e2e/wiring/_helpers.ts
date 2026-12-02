/**
 * Helpers private to e2e/wiring (E2E_WIRING). Not a spec file (the config only matches `*.spec.ts`).
 *
 * Server Actions are plain POST requests carrying a `Next-Action` id. The UI is used once to LEARN the id
 * and the page URL of an action; after that the same request is replayed with hand-made arguments, so the
 * SERVER side of each rule (zod, pricing, auth, limits) is exercised without going through the client checks.
 */
import { expect, type APIRequestContext, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { test as baseTest, type Issues } from "../support/fixtures";
import { CART_KEY, GUEST } from "../support/data";

// ---------------------------------------------------------------------------- numbers

/** "3 550 DA" (NBSP / NNBSP grouping) -> 3550. */
export function parseDA(text: string | null | undefined): number {
  const digits = (text ?? "").replace(/[^\d-]/g, "");
  if (!digits) return Number.NaN;
  return Number(digits);
}

/** The desktop and mobile trees both render the totals; only one is visible. */
export const tid = (page: Page, id: string) => page.locator(`[data-testid="${id}"]:visible`).first();

export interface UiTotals {
  subtotal: number;
  /** null when shown as "OFFERTE" is 0; null when absent. */
  fee: number | null;
  discount: number;
  total: number;
}

/** Reads the totals block of /commande or /panier (server quote shown by the UI). */
export async function readTotals(page: Page): Promise<UiTotals> {
  const subtotal = parseDA(await tid(page, "subtotal").textContent());
  const feeEl = tid(page, "delivery-fee");
  const feeText = (await feeEl.count()) ? await feeEl.textContent() : null;
  const fee = feeText === null ? null : /OFFERTE/i.test(feeText) ? 0 : parseDA(feeText);
  const discountEl = tid(page, "discount");
  const discount = (await discountEl.count()) ? parseDA(await discountEl.textContent()) : 0;
  const total = parseDA(await tid(page, "total").textContent());
  return { subtotal, fee, discount, total };
}

/** Waits until the quote shown on screen is settled (no `aria-busy` block). */
export async function quoteSettled(page: Page): Promise<void> {
  await expect(tid(page, "total")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("[aria-busy='true']")).toHaveCount(0, { timeout: 20_000 });
}

export async function pickZone(page: Page, label = "Hydra / Sidi Yahia"): Promise<void> {
  await page.getByLabel("Commune").selectOption({ label });
}

let seedCounter = 0;

/**
 * Puts a cart (any shape, to simulate tampering) into localStorage before the NEXT page load, through an init script that
 * runs once per call. Unlike `cartWith` it does not open /menu first: the long-lived /menu page logs dev-only
 * image-preload warnings (TODO.md #19) that would fail slow tests for a reason unrelated to what they check.
 */
export async function seedCart(page: Page, cart: unknown): Promise<void> {
  const flag = `e2e-seed-${Date.now()}-${++seedCounter}`;
  await page.addInitScript(
    ([key, value, f]) => {
      try {
        if (sessionStorage.getItem(f)) return;
        sessionStorage.setItem(f, "1");
        localStorage.setItem(key, value);
      } catch {
        /* opaque origin (about:blank) */
      }
    },
    [CART_KEY, JSON.stringify({ version: 2, cart, favorites: [] }), flag] as const,
  );
}

/** Cart in localStorage, then /commande with a commune picked and a settled quote. */
export async function openCheckout(page: Page, lines: { slug: string; quantity: number }[], zoneLabel = "Hydra / Sidi Yahia"): Promise<void> {
  await seedCart(page, lines);
  await page.goto("/commande", { waitUntil: "load" });
  await pickZone(page, zoneLabel);
  await quoteSettled(page);
}

// ---------------------------------------------------------------------------- replaying Server Actions

export interface ActionRef {
  id: string;
  /** The page the action was called from (Next resolves the action against it). */
  url: string;
}

/** Result envelope of an action (ORCHESTRATION 3.1), loosely typed on purpose: specs assert on what they need. */
export interface ActionResponse {
  ok: boolean;
  code?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
  data?: Record<string, unknown> & { total?: number };
}

/** Quote DTO fields the specs read. */
export interface QuoteData {
  lines: { slug: string; name: string; unitPrice: number; quantity: number; lineTotal: number; status: string }[];
  subtotal: number;
  deliveryFee: number | null;
  discount: number;
  total: number;
  freeDeliveryThreshold: number;
  amountToFreeDelivery: number;
  canOrder: boolean;
  zone: { id: string } | null;
  promo: { code: string; status: string; message: string | null } | null;
  ordering: { state: string; message?: string | null };
}

/**
 * Runs `trigger` (a UI gesture) and records the first Server Action POST whose body satisfies `pick`.
 * With `abort: true` the request is cancelled before it reaches the server (nothing is written), and the
 * captured request body (a single-use Turnstile token included) is returned for a later replay.
 */
export async function learnAction(
  page: Page,
  trigger: () => Promise<void>,
  pick: (body: string) => boolean,
  opts: { abort?: boolean; /** Run `trigger` again every few seconds until the request is seen (a Turnstile token may not be ready yet). */ retry?: boolean } = {},
): Promise<ActionRef & { body: string }> {
  let found: (ActionRef & { body: string }) | null = null;
  const handler = async (route: import("@playwright/test").Route) => {
    const req = route.request();
    const id = req.headers()["next-action"];
    const body = req.postData() ?? "";
    if (req.method() === "POST" && id && pick(body)) {
      found ??= { id, url: req.url(), body };
      if (opts.abort) return route.abort("aborted");
    }
    return route.continue();
  };
  await page.route("**/*", handler);
  try {
    if (opts.retry) {
      for (let i = 0; i < 10 && found === null; i++) {
        await trigger();
        for (let w = 0; w < 6 && found === null; w++) await page.waitForTimeout(500);
      }
    } else await trigger();
    await expect.poll(() => found !== null, { timeout: 10_000, message: "the expected Server Action request was never sent by the UI" }).toBe(true);
  } finally {
    await page.unroute("**/*", handler);
  }
  return found!;
}

/** Parses the RSC flight response of a Server Action into the `ActionResult` it returned. */
export function parseActionResponse(text: string): ActionResponse {
  for (const line of text.split("\n")) {
    const m = /^[0-9a-f]+:(\{.*\})$/.exec(line);
    if (!m) continue;
    try {
      const parsed = JSON.parse(m[1]) as ActionResponse;
      if (typeof parsed === "object" && parsed && "ok" in parsed) return parsed;
    } catch {
      /* not the result line */
    }
  }
  throw new Error(`e2e: no ActionResult in the action response:\n${text.slice(0, 600)}`);
}

export async function callAction(request: APIRequestContext, ref: ActionRef, args: unknown[], opts: { fakeSessionCookie?: boolean } = {}): Promise<ActionResponse> {
  const res = await request.post(ref.url, {
    headers: {
      "next-action": ref.id,
      "content-type": "text/plain;charset=UTF-8",
      accept: "text/x-component",
      // proxy.ts redirects /admin/* callers without ANY session cookie before the action runs; a bogus cookie reaches the action's own check.
      ...(opts.fakeSessionCookie ? { cookie: "better-auth.session_token=not-a-real-session" } : {}),
    },
    data: JSON.stringify(args),
  });
  expect(res.status(), "a Server Action answers 200 even when it refuses (never a 5xx)").toBe(200);
  return parseActionResponse(await res.text());
}

/** Learns the `quoteCart` action from the checkout page (one real quote, nothing written). */
export async function learnQuote(page: Page): Promise<ActionRef> {
  return learnAction(
    page,
    async () => {
      await seedCart(page, [{ slug: "rechta-imperiale", quantity: 1 }]);
      await page.goto("/commande", { waitUntil: "load" });
    },
    (b) => b.includes('"lines"') && b.includes('"zoneId"') && !b.includes('"contact"'),
  );
}

export const quote = async (request: APIRequestContext, ref: ActionRef, input: unknown) => {
  const r = await callAction(request, ref, [input]);
  return { ...r, quote: r.ok ? (r.data as unknown as QuoteData) : null };
};

// ---------------------------------------------------------------------------- checkout form

/** Fills the guest/customer checkout form (fields that are absent for a signed-in customer are skipped). */
export async function fillCheckout(page: Page, over: Partial<{ fullName: string; phone: string; email: string; street: string; building: string; zone: string }> = {}): Promise<void> {
  await page.getByLabel(/Nom et Prénom/).fill(over.fullName ?? GUEST.fullName);
  await page.getByLabel(/Numéro de mobile/).fill(over.phone ?? GUEST.phone);
  const email = page.getByLabel(/Email \(facultatif\)/);
  if (await email.count()) await email.fill(over.email ?? GUEST.email);
  const commune = page.getByLabel("Commune");
  if (await commune.count()) await commune.selectOption({ label: over.zone ?? "Hydra / Sidi Yahia" });
  await page.getByLabel(/Rue \/ Voie/).fill(over.street ?? GUEST.street);
  await page.getByLabel(/Bâtiment/).fill(over.building ?? GUEST.building);
}

export const confirmButton = (page: Page) => page.getByRole("button", { name: /Confirmer la commande/ }).first();

/** Opens /commande with a cart, fills it, and lets the submit be intercepted: returns the replayable `placeOrder` request (nothing is placed). */
export async function learnPlaceOrder(page: Page, lines: { slug: string; quantity: number }[]): Promise<ActionRef & { body: string }> {
  await seedCart(page, lines);
  await page.goto("/commande", { waitUntil: "load" });
  await fillCheckout(page);
  await quoteSettled(page);
  const confirm = confirmButton(page);
  await expect(confirm).toBeEnabled();
  return learnAction(page, () => confirm.click(), (b) => b.includes('"contact"'), { abort: true, retry: true });
}

/** Replaces the first argument of a captured action body and replays it. */
export function withInput(body: string, patch: (input: Record<string, unknown>) => Record<string, unknown>): unknown[] {
  const args = JSON.parse(body) as unknown[];
  args[0] = patch(args[0] as Record<string, unknown>);
  return args;
}

/** React logs a nested-form hydration error on /commande for signed-in customers (TODO.md #22). Drop only that known message. */
export function forgetKnownBug22(issues: Issues): void {
  const known = /cannot be a descendant of|cannot contain a nested|hydration/i;
  issues.console = issues.console.filter((m) => !known.test(m));
  issues.pageErrors = issues.pageErrors.filter((m) => !known.test(m));
}

// ---------------------------------------------------------------------------- accounts

/** Creates a throwaway customer through the real sign-up form and returns its signed-in context. The welcome code is issued with it. */
export async function signUpFresh(browser: Browser, tag: string, retried = false): Promise<{ ctx: BrowserContext; page: Page; email: string; password: string }> {
  const stamp = Date.now().toString(36);
  const email = `e2e.${tag}.${stamp}@example.dz`;
  const password = "Dentelle2025x1";
  const ctx = await browser.newContext({ locale: "fr-DZ", timezoneId: "Africa/Algiers" });
  const page = await ctx.newPage();
  await page.goto("/connexion?mode=inscription", { waitUntil: "load" });
  await page.getByLabel("Prénom").fill("Test");
  await page.getByLabel("Nom", { exact: true }).fill(`Wiring ${tag}`);
  // A unique valid mobile per account: the sign-up refuses a phone number that already has an account.
  const phone = `05${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
  await page.getByLabel("Numéro de mobile").fill(phone);
  await page.getByLabel("Adresse email").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("checkbox").check();
  const submit = page.getByRole("button", { name: "Créer mon compte" });
  // The form refuses to send until the Turnstile test token is there ("Vérification anti-robot en cours"): click until the
  // request really leaves, but NEVER resend after that (sign-up is limited to 5 per hour per IP, failed attempts count).
  let sent = false;
  const onRequest = (r: import("@playwright/test").Request) => {
    if (r.method() === "POST" && r.headers()["next-action"] && (r.postData() ?? "").includes('"firstName"')) sent = true;
  };
  page.on("request", onRequest);
  for (let i = 0; i < 20 && !sent; i++) {
    await submit.click();
    await page.waitForTimeout(2_000);
  }
  page.off("request", onRequest);
  if (!sent) throw new Error("e2e: the sign-up form never sent its request (Turnstile token missing?)");
  try {
    await expect(page).not.toHaveURL(/\/connexion/, { timeout: 30_000 });
  } catch {
    const alerts = (await page.getByRole("alert").allTextContents()).join(" | ");
    const wait = /Réessayez dans (\d+) minute/.exec(alerts);
    // Sign-up is limited to 5 per hour per IP and the other suites use it too: if the wait is short, wait it out once.
    if (wait && Number(wait[1]) <= 12 && !retried) {
      await ctx.close();
      await new Promise((r) => setTimeout(r, (Number(wait[1]) + 1) * 60_000));
      return signUpFresh(browser, tag, true);
    }
    throw new Error(`e2e: sign-up did not complete: ${alerts || "no message"}`);
  }
  return { ctx, page, email, password };
}

/** The tracking JSON of an order as seen by `request` (cookies of its context). */
export async function trackingOf(request: APIRequestContext, orderId: string, token?: string | null) {
  const res = await request.get(`/api/orders/${orderId}/tracking${token ? `?t=${encodeURIComponent(token)}` : ""}`);
  return { status: res.status(), json: res.status() === 200 ? ((await res.json()) as Record<string, unknown>) : null, headers: res.headers() };
}

export function tokenOf(trackingPath: string): string | null {
  return new URL(trackingPath, "http://x").searchParams.get("t");
}

/**
 * `test` for the wiring specs: the shared one, plus removal of ONE third-party warning that every page with the
 * Turnstile widget logs on http://localhost ("postMessage ... target origin https://challenges.cloudflare.com").
 * It comes from Cloudflare's script, not from the app; a change request asks E2E_FOUNDATION to allowlist it
 * (ORCHESTRATION CR-W1). Nothing else is filtered.
 */
export const test = baseTest.extend<{ turnstileNoise: void }>({
  turnstileNoise: [
    async ({ issues }, provide) => {
      await provide();
      const noise = /Failed to execute 'postMessage' on 'DOMWindow': The target origin provided \('https:\/\/challenges\.cloudflare\.com'\)/;
      // Dev-only Next image hints, TODO.md #5 (LCP, "not a bug") and #19 (preload not used): not what these specs check.
      const devImage = /was detected as the Largest Contentful Paint|preloaded using link preload but not used/;
      issues.console = issues.console.filter((m) => !noise.test(m) && !devImage.test(m));
    },
    { auto: true },
  ],
});

/** Better Auth allows 10 sign-ins per minute per IP and three agents share this IP: wait and retry when told to slow down. */
export async function withSignInRetry<T>(fn: () => Promise<T>): Promise<T> {
  let last: unknown;
  for (let i = 0; i < 20; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      if (!/429|rate limit/i.test(String(e))) throw e;
      await new Promise((r) => setTimeout(r, 10_000));
    }
  }
  throw last;
}

/** POST /api/auth/sign-in/email, retrying while the IP limit answers 429. Returns the final response. */
export async function postSignIn(request: APIRequestContext, email: string, password: string) {
  const origin = process.env.BETTER_AUTH_URL ?? "";
  let res = await request.post("/api/auth/sign-in/email", { data: { email, password }, headers: { "content-type": "application/json", origin } });
  for (let i = 0; i < 20 && res.status() === 429; i++) {
    await new Promise((r) => setTimeout(r, 10_000));
    res = await request.post("/api/auth/sign-in/email", { data: { email, password }, headers: { "content-type": "application/json", origin } });
  }
  return res;
}

/**
 * Guest checkout through the real UI (same steps as `placeGuestOrder` in support/fixtures). That helper waits on the FIRST
 * "Total net à régler" text, which on desktop is the hidden mobile copy (see ORCHESTRATION CR-W2), so it cannot be used here.
 */
export async function placeGuest(page: Page): Promise<{ orderId: string; trackingPath: string }> {
  await page.goto("/commande", { waitUntil: "load" });
  await fillCheckout(page);
  await quoteSettled(page);
  const confirm = confirmButton(page);
  await expect(confirm).toBeEnabled();
  // Nothing is sent while the Turnstile test token or hydration is not ready (the click does nothing, or the page reloads): then it is
  // safe to click again. Once a placeOrder request has left, NEVER click again (guest orders are limited to 5 per 10 minutes per IP,
  // shared by all suites).
  let sent = false;
  const onRequest = (r: import("@playwright/test").Request) => {
    if (r.method() === "POST" && r.headers()["next-action"] && (r.postData() ?? "").includes('"contact"')) sent = true;
  };
  page.on("request", onRequest);
  const done = () => /commande\/confirmation\?id=/.test(page.url());
  try {
    for (let i = 0; i < 12 && !sent && !done(); i++) {
      // A reload (click before hydration) empties the form: refill it.
      if (!(await page.getByLabel(/Nom et Prénom/).inputValue().catch(() => "x"))) await fillCheckout(page);
      await confirmButton(page).click();
      await page.waitForTimeout(2_500);
    }
    if (sent && !done()) await page.waitForURL(/commande\/confirmation\?id=/, { timeout: 40_000 }).catch(() => undefined);
  } finally {
    page.off("request", onRequest);
  }
  if (!done()) {
    const said = (await page.locator("[role=status], [role=alert], [data-sonner-toast], [data-testid=toast]").allTextContents()).join(" | ");
    throw new Error(`e2e: the guest order was not accepted. The page says: ${said || "(nothing)"}`);
  }
  const url = new URL(page.url());
  const orderId = url.searchParams.get("id") ?? "";
  const token = url.searchParams.get("t");
  return { orderId, trackingPath: `/suivi?id=${orderId}${token ? `&t=${token}` : ""}` };
}
