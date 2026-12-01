/**
 * AUDIT 1: dead-end crawler (TEST_PLAN B5).
 *
 * Visits every storefront route and exercises every link, button, tab, chip and icon. For each control it records
 * one outcome: navigation | network call | DOM change | toast | nothing happened (+ skipped / disabled).
 * Findings never fail the test. Writes e2e/.output/audit/dead-ends.<project>.json.
 *
 * Safety: every non-GET request made by the page is aborted in the browser (and counted as a "network call"), so a
 * click can never place an order, sign out, delete an account or change data. Sign-out, account deletion and
 * "Confirmer la commande" are not even clicked. Same-site links are verified with a request instead of a click.
 * Known findings of TODO.md #18 to #34 are referenced, not rediscovered.
 */
import { test, type BrowserContext, type Page } from "@playwright/test";
import { asCustomer, cartWith } from "../support/fixtures";
import { SLUGS } from "../support/data";
import { Findings, newProjectContext, signInPatiently, type ProjectCtxArgs } from "./findings";

const BUDGET_MS = Number(process.env.AUDIT_BUDGET_MS ?? 200_000);
const SEL = 'a, button, [role="tab"], [role="button"], [role="switch"], [role="menuitem"], summary, input[type="checkbox"], input[type="radio"]';
/** Never clicked, even though non-GET requests are blocked: they have client-side effects (sign-out, account removal, order placement). */
const NEVER_CLICK = /d[ée]connexion|se d[ée]connecter|supprimer (le |mon )?compte|confirmer la commande|passer la commande|valider la commande/i;
/** A disabled control is acceptable when the text around it explains why. */
const REASON = /ferm[ée]|indisponible|ajoutez|choisissez|s[ée]lectionnez|remplissez|vide|minimum|ouvre|rupture|[ée]puis[ée]|veuillez|requis|obligatoire|en pause|hors|commune|compl[ée]t|saisissez|renseignez|connect[ée]/i;

interface Ctl {
  k: string;
  tag: string;
  role: string;
  name: string;
  href: string | null;
  target: string | null;
  rel: string | null;
  disabled: boolean;
  type: string;
  region: string;
  state: string;
  ctx: string;
  title: string;
  described: boolean;
  w: number;
  h: number;
}

type Outcome = "navigation" | "network call" | "DOM change" | "toast" | "nothing happened" | "skipped" | "disabled" | "link checked";

interface Row {
  route: string;
  region: string;
  kind: string;
  name: string;
  href: string | null;
  outcome: Outcome;
  detail: string;
}

interface Aud {
  __aud?: { m: number };
}

async function tag(page: Page, overlay: boolean): Promise<Ctl[]> {
  return page.evaluate(
    ({ sel, overlay }) => {
      const counts: Record<string, number> = {};
      const out: Ctl[] = [];
      const root: ParentNode | null | undefined = overlay
        ? Array.from(document.querySelectorAll('[role="dialog"],[aria-modal="true"],dialog[open]')).pop()
        : document;
      if (!root) return out;
      root.querySelectorAll(sel).forEach((el) => {
        const h = el as HTMLElement;
        const r = h.getBoundingClientRect();
        const cs = getComputedStyle(h);
        if (r.width < 1 || r.height < 1 || cs.visibility === "hidden" || cs.display === "none" || h.closest("[inert]")) return;
        const clone = h.cloneNode(true) as HTMLElement;
        clone.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
        const text = (clone.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
        const labelledby = h.getAttribute("aria-labelledby");
        const lbl = labelledby ? (document.getElementById(labelledby.split(" ")[0])?.textContent ?? "").trim() : "";
        const imgAlt = h.querySelector("img[alt]")?.getAttribute("alt") ?? "";
        const title = h.getAttribute("title") ?? "";
        const name = (h.getAttribute("aria-label") ?? "").trim() || lbl || text || imgAlt || title;
        const tagName = h.tagName.toLowerCase();
        const role = h.getAttribute("role") ?? "";
        const href = tagName === "a" ? h.getAttribute("href") : null;
        const key = `${tagName}|${role}|${name}|${href ?? ""}`;
        counts[key] = (counts[key] ?? 0) + 1;
        let hash = 5381;
        for (let i = 0; i < key.length; i++) hash = ((hash << 5) + hash + key.charCodeAt(i)) | 0;
        const k = `${(hash >>> 0).toString(36)}-${counts[key]}`;
        h.setAttribute("data-audit-k", k);
        const region = h.closest('[role="dialog"],[aria-modal="true"]') ? "dialog" : h.closest("header") ? "header" : h.closest("footer") ? "footer" : h.closest("nav") ? "nav" : h.closest("main") ? "main" : "body";
        let ctx = "";
        let p: HTMLElement | null = h.parentElement;
        for (let i = 0; i < 3 && p; i++, p = p.parentElement) ctx = (p.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 400);
        const state = ["aria-pressed", "aria-selected", "aria-expanded", "aria-checked", "aria-current"].map((a) => (h.hasAttribute(a) ? `${a}=${h.getAttribute(a)}` : "")).filter(Boolean).join(" ");
        out.push({
          k,
          tag: tagName,
          role,
          name,
          href,
          target: tagName === "a" ? h.getAttribute("target") : null,
          rel: tagName === "a" ? h.getAttribute("rel") : null,
          disabled: (h as HTMLButtonElement).disabled === true || h.getAttribute("aria-disabled") === "true",
          type: h.getAttribute("type") ?? "",
          region,
          state,
          ctx,
          title,
          described: !!h.getAttribute("aria-describedby"),
          w: Math.round(r.width),
          h: Math.round(r.height),
        });
      });
      return out;
    },
    { sel: SEL, overlay },
  );
}

async function observe(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as Aud;
    if (w.__aud) return;
    w.__aud = { m: 0 };
    new MutationObserver((l) => {
      if (w.__aud) w.__aud.m += l.length;
    }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true, attributeFilter: ["class", "style", "hidden", "aria-expanded", "aria-selected", "aria-pressed", "aria-checked", "open", "data-state", "aria-hidden", "src", "value", "disabled"] });
  });
}

interface Snap {
  url: string;
  dialogs: number;
  statuses: string[];
  ls: string;
  m: number;
  self: string;
}

async function snap(page: Page, k: string): Promise<Snap> {
  return page.evaluate((k) => {
    const w = window as unknown as Aud;
    const self = document.querySelector(`[data-audit-k="${k}"]`);
    let ls = "";
    try {
      ls = JSON.stringify(Object.entries(localStorage));
    } catch {
      /* storage unavailable */
    }
    return {
      url: location.href,
      dialogs: document.querySelectorAll('[role="dialog"],[aria-modal="true"],dialog[open]').length,
      statuses: Array.from(document.querySelectorAll('[role="status"],[role="alert"]')).map((e) => (e.textContent ?? "").trim()).filter(Boolean),
      ls,
      m: w.__aud?.m ?? 0,
      self: self ? `${self.className}|${self.getAttribute("aria-pressed")}|${self.getAttribute("aria-selected")}|${self.getAttribute("aria-expanded")}|${self.getAttribute("aria-checked")}|${(self as HTMLInputElement).checked ?? ""}` : "gone",
    };
  }, k);
}

interface RouteCase {
  path: string;
  label: string;
  cart?: boolean;
}

const GUEST_ROUTES: RouteCase[] = [
  { path: "/", label: "/" },
  { path: "/menu", label: "/menu" },
  { path: `/menu/${SLUGS.rechta}`, label: "/menu/[slug]" },
  { path: "/panier", label: "/panier (empty)" },
  { path: "/panier", label: "/panier (with items)", cart: true },
  { path: "/commande", label: "/commande (with items)", cart: true },
  { path: "/commande/confirmation", label: "/commande/confirmation (no params)" },
  { path: "/compte", label: "/compte (guest)" },
  { path: "/compte/commandes", label: "/compte/commandes (guest)" },
  { path: "/suivi", label: "/suivi (no params)" },
  { path: "/favoris", label: "/favoris" },
  { path: "/connexion", label: "/connexion" },
  { path: "/confidentialite", label: "/confidentialite" },
  { path: "/menu/plat-inexistant-xyz", label: "/menu/[unknown slug]" },
];

const CUSTOMER_ROUTES: RouteCase[] = [
  { path: "/compte", label: "/compte (customer)" },
  { path: "/compte/commandes", label: "/compte/commandes (customer)" },
  { path: "/commande", label: "/commande (customer, with items)", cart: true },
  { path: "/suivi", label: "/suivi (customer, no params)" },
  { path: "/favoris", label: "/favoris (customer)" },
];

async function crawl(ctx: BrowserContext, routes: RouteCase[], who: string, f: Findings, rows: Row[], baseURL: string, deadline: number): Promise<void> {
  const page = await ctx.newPage();
  const origin = new URL(baseURL).origin;
  const consoleSeen = new Set<string>();
  let route = "";
  const reqs: { method: string; url: string; type: string; prefetch: boolean }[] = [];
  const linkCache = new Map<string, number>();
  const seenChrome = new Set<string>();

  await ctx.route("**/*", (r) => {
    const m = r.request().method();
    if (m !== "GET" && m !== "HEAD" && m !== "OPTIONS") return r.abort("blockedbyclient");
    return r.continue();
  });
  page.on("request", (rq) => {
    const h = rq.headers();
    reqs.push({ method: rq.method(), url: rq.url(), type: rq.resourceType(), prefetch: !!h["next-router-prefetch"] || h["purpose"] === "prefetch" || h["sec-purpose"]?.includes("prefetch") === true });
  });
  page.on("console", (m) => {
    if (m.type() !== "error" && m.type() !== "warning") return;
    const t = m.text().replace(/\s+/g, " ").slice(0, 220);
    if (/blockedbyclient|ERR_BLOCKED_BY_CLIENT|Failed to load resource.*blocked/i.test(t)) return;
    if (consoleSeen.has(`${route}|${t}`)) return;
    consoleSeen.add(`${route}|${t}`);
    const hydration = /hydrat|cannot be a descendant|did not match/i.test(t);
    f.add(hydration ? "medium" : "low", route, `Console ${m.type()} while crawling`, t);
  });
  page.on("pageerror", (e) => f.add("medium", route, "Uncaught page error while crawling", `${e.name}: ${e.message}`.slice(0, 300)));

  const load = async (path: string, cart: boolean) => {
    if (cart) await cartWith(page, [{ slug: SLUGS.rechta, quantity: 2 }, { slug: SLUGS.boureks, quantity: 1 }]);
    const res = await page.goto(path, { waitUntil: "load", timeout: 90_000 });
    await page.waitForTimeout(1500);
    return res;
  };

  const checkLink = async (c: Ctl, label: string): Promise<{ outcome: Outcome; detail: string }> => {
    const href = c.href ?? "";
    if (/^(tel|mailto|sms|whatsapp):/i.test(href)) {
      if (/^tel:/i.test(href) && !/^tel:\+?[\d\s().-]{6,}$/i.test(href)) f.add("low", label, `Malformed tel: link "${href}"`, c.name);
      return { outcome: "link checked", detail: `${href.split(":")[0]} link` };
    }
    let url: URL;
    try {
      url = new URL(href, page.url());
    } catch {
      f.add("medium", label, `Unparsable href "${href}"`, c.name);
      return { outcome: "nothing happened", detail: "unparsable href" };
    }
    if (url.origin !== origin) {
      if (c.target === "_blank" && !/noopener|noreferrer/.test(c.rel ?? "")) f.add("low", label, `External link opens a new tab without rel="noopener"`, `${c.name} -> ${url.origin}`);
      return { outcome: "link checked", detail: `external ${url.origin}` };
    }
    const key = url.pathname + url.search;
    if (!linkCache.has(key)) {
      try {
        const res = await page.request.get(url.href, { maxRedirects: 5, failOnStatusCode: false, timeout: 60_000 });
        linkCache.set(key, res.status());
      } catch (e) {
        linkCache.set(key, -1);
        f.add("medium", label, `Link request failed: ${key}`, String(e).slice(0, 200));
      }
    }
    const status = linkCache.get(key) ?? -1;
    if (status >= 400) f.add("high", label, `Link to a missing page: ${key} answers ${status}`, `control "${c.name}"`);
    return { outcome: "link checked", detail: `${key} -> ${status}` };
  };

  for (const rc of routes) {
    if (Date.now() > deadline) {
      f.add("info", rc.label, "Route not crawled: time budget exhausted", `budget ${BUDGET_MS} ms`);
      continue;
    }
    route = `${who} ${rc.label}`;
    let res;
    try {
      res = await load(rc.path, !!rc.cart);
    } catch (e) {
      f.add("high", route, "Route failed to load", String(e).slice(0, 300));
      continue;
    }
    const startUrl = page.url();
    const status = res?.status() ?? 0;
    const h1 = (await page.locator("h1").first().textContent({ timeout: 1000 }).catch(() => null))?.trim() ?? "";
    if (status >= 400 && rc.path !== "/menu/plat-inexistant-xyz") f.add("high", route, `Route answers HTTP ${status}`, startUrl);
    if (rc.path === "/menu/plat-inexistant-xyz") f.add("info", route, `Unknown product answers HTTP ${status} (soft 404, TODO.md #18)`, startUrl);
    if (new URL(startUrl).pathname !== rc.path.split("?")[0] && !/connexion|compte/.test(startUrl)) f.add("info", route, `Route redirected to ${new URL(startUrl).pathname}`, `${rc.path} -> ${startUrl}`);
    await observe(page);

    const controls = await tag(page, false);
    f.extra[`route:${route}`] = { status, h1, url: startUrl };
    f.extra[`controls:${route}`] = controls.length;

    const handle = async (c: Ctl, inOverlay: boolean): Promise<void> => {
      const where = `${route}${inOverlay ? " [overlay]" : ""}`;
      const kind = c.role || c.tag;
      const rec = (outcome: Outcome, detail: string) => rows.push({ route, region: inOverlay ? "dialog" : c.region, kind, name: c.name, href: c.href, outcome, detail });
      const chromeKey = `${c.tag}|${c.role}|${c.name}|${c.href}|${c.region}`;
      if ((c.region === "header" || c.region === "footer" || c.region === "nav") && !inOverlay) {
        if (seenChrome.has(chromeKey)) return;
        seenChrome.add(chromeKey);
      }
      if (!c.name) f.add("low", where, `${kind} without an accessible name`, `${c.tag}${c.href ? ` href=${c.href}` : ""} ${c.w}x${c.h}`);

      if (c.disabled) {
        const reason = c.title || c.described || REASON.test(c.ctx);
        rec("disabled", reason ? "reason stated nearby" : "no reason stated");
        if (!reason) f.add("medium", where, `Disabled control with no stated reason: "${c.name}"`, `context: ${c.ctx.slice(0, 200)}`);
        return;
      }
      if (NEVER_CLICK.test(c.name)) {
        rec("skipped", "destructive or order-placing, not clicked by design");
        return;
      }
      if (c.tag === "a" && c.href !== null) {
        const h = c.href.trim();
        if (h === "" || h === "#" || /^javascript:/i.test(h)) {
          f.add("medium", where, `Link with dead href "${h}": "${c.name}"`, `${c.w}x${c.h}`);
          rec("nothing happened", `dead href ${JSON.stringify(h)}`);
          return;
        }
        if (!h.startsWith("#")) {
          const r = await checkLink(c, where);
          rec(r.outcome, r.detail);
          return;
        }
      }
      if (c.tag === "a" && c.href === null && !c.role) {
        f.add("low", where, `Anchor without href and role: "${c.name}"`, "");
        rec("nothing happened", "anchor without href");
        return;
      }

      const loc = page.locator(`[data-audit-k="${c.k}"]`).first();
      if ((await loc.count()) === 0) {
        rec("skipped", "element vanished before click");
        return;
      }
      await observe(page);
      const a = await snap(page, c.k);
      await page.waitForTimeout(150);
      const noise = (await snap(page, c.k)).m - a.m;
      const b = await snap(page, c.k);
      const mark = reqs.length;
      try {
        await loc.click({ timeout: 4000, noWaitAfter: true });
      } catch {
        // Obstructed or detached: fall back to a DOM click and say so.
        const ok = await loc.evaluate((e) => (e as HTMLElement).click()).then(() => true, () => false);
        if (!ok) {
          rec("skipped", "could not be clicked (detached or obstructed)");
          f.add("low", where, `Control could not be clicked: "${c.name}"`, "detached or covered by another element");
          return;
        }
        f.add("low", where, `Control covered by another element, only a DOM click works: "${c.name}"`, `${c.w}x${c.h}`);
      }
      await page.waitForTimeout(700);
      const after = await snap(page, c.k).catch(() => null);
      const newReqs = reqs.slice(mark).filter((r) => !r.prefetch && !/\/_next\/(static|image)/.test(r.url) && !["image", "font", "stylesheet", "media", "script"].includes(r.type));
      const posts = newReqs.filter((r) => r.method !== "GET");
      const fetches = newReqs.filter((r) => r.type === "fetch" || r.type === "xhr");

      let outcome: Outcome;
      let detail = "";
      if (!after || after.url !== b.url) {
        outcome = "navigation";
        detail = after ? `${new URL(b.url).pathname} -> ${new URL(after.url).pathname}` : "page replaced";
      } else if (after.statuses.some((s) => !b.statuses.includes(s))) {
        outcome = "toast";
        detail = after.statuses.filter((s) => !b.statuses.includes(s)).join(" / ").slice(0, 160);
      } else if (posts.length || fetches.length) {
        outcome = "network call";
        detail = [...posts, ...fetches].map((r) => `${r.method} ${new URL(r.url).pathname}`).slice(0, 3).join(", ") + (posts.length ? " (blocked by the audit)" : "");
      } else if (after.dialogs !== b.dialogs || after.ls !== b.ls || after.self !== b.self || after.m - b.m > Math.max(2, noise * 5 * 1.5)) {
        outcome = "DOM change";
        detail = after.dialogs !== b.dialogs ? `dialogs ${b.dialogs} -> ${after.dialogs}` : after.ls !== b.ls ? "local storage changed" : after.self !== b.self ? "control state changed" : `${after.m - b.m} mutations`;
      } else {
        outcome = "nothing happened";
        const already = /(pressed|selected|checked|current)=(true|page)/.test(c.state);
        detail = already ? "already active" : "";
        if (!already) f.add("medium", where, `Nothing visible happens on click: "${c.name}"`, `${kind}${c.href ? ` href=${c.href}` : ""} ${c.w}x${c.h}`);
      }
      if (outcome === "toast" && !posts.length && !fetches.length && !after?.ls.length) f.add("low", where, `Control only shows a toast, no server call: "${c.name}"`, detail);
      rec(outcome, detail);

      if (outcome === "navigation") {
        await load(rc.path, !!rc.cart).catch(() => undefined);
        await observe(page);
        await tag(page, false);
      } else if (after && after.dialogs > b.dialogs && !inOverlay) {
        // One level into the sheet, dialog or menu that just opened.
        const inner = await tag(page, true);
        for (const ic of inner.slice(0, 12)) {
          if (Date.now() > deadline) break;
          if (/^(fermer|close)$/i.test(ic.name)) continue;
          await handle(ic, true);
          if (page.url() !== startUrl) break;
        }
        await page.keyboard.press("Escape").catch(() => undefined);
        await page.waitForTimeout(300);
        if (page.url() !== startUrl) {
          await load(rc.path, !!rc.cart).catch(() => undefined);
          await observe(page);
          await tag(page, false);
        }
      } else if (after && after.dialogs === b.dialogs) {
        await page.keyboard.press("Escape").catch(() => undefined);
      }
    };

    const snapshotList = [...controls];
    let n = 0;
    for (const c of snapshotList) {
      if (Date.now() > deadline) {
        f.add("info", route, `Crawl stopped after ${n} of ${snapshotList.length} controls: time budget exhausted`, `budget ${BUDGET_MS} ms`);
        break;
      }
      n++;
      await handle(c, false).catch((e) => {
        rows.push({ route, region: c.region, kind: c.role || c.tag, name: c.name, href: c.href, outcome: "skipped", detail: `crawler error: ${String(e).slice(0, 120)}` });
        f.add("info", route, `Crawler could not process "${c.name}"`, String(e).slice(0, 200));
      });
    }
  }
  await page.close();
}

test.describe("dead-end crawler", () => {
  test.setTimeout(BUDGET_MS + 330_000);

  test("guest crawl", async ({ browser, contextOptions, viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, locale, timezoneId, baseURL }, testInfo) => {
    const f = new Findings("DE");
    const rows: Row[] = [];
    const args: ProjectCtxArgs = { contextOptions, viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, locale, timezoneId, baseURL };
    const ctx = await newProjectContext(browser, args);
    try {
      await crawl(ctx, GUEST_ROUTES, "guest", f, rows, baseURL ?? "http://localhost:3200", Date.now() + BUDGET_MS);
    } finally {
      await ctx.close();
      summarize(f, rows);
      await f.flush("dead-ends-guest", testInfo);
    }
  });

  test("customer crawl", async ({ browser, contextOptions, viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, locale, timezoneId, baseURL }, testInfo) => {
    const f = new Findings("DC");
    const rows: Row[] = [];
    const args: ProjectCtxArgs = { contextOptions, viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, locale, timezoneId, baseURL };
    const signed = await signInPatiently(browser, (b) => asCustomer(b));
    const state = await signed.storageState();
    await signed.close();
    const ctx = await newProjectContext(browser, args, { storageState: state });
    try {
      await crawl(ctx, CUSTOMER_ROUTES, "customer", f, rows, baseURL ?? "http://localhost:3200", Date.now() + BUDGET_MS);
    } finally {
      await ctx.close();
      summarize(f, rows);
      await f.flush("dead-ends-customer", testInfo);
    }
  });
});

function summarize(f: Findings, rows: Row[]): void {
  const by: Record<string, number> = {};
  for (const r of rows) by[r.outcome] = (by[r.outcome] ?? 0) + 1;
  f.extra.outcomes = by;
  f.extra.controls = rows;
  console.log(`[audit] dead-ends outcomes: ${JSON.stringify(by)}`);
}
