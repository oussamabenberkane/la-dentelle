/**
 * AUDIT 3: Algerian fit (TEST_PLAN B5).
 *
 * Tests what exists (phone formats, Algiers time under another browser time zone, price formatting, wrapping at 320 px)
 * and records the gaps the owner may want to decide on, each verified against the UI or the source.
 * Findings never fail the test. Writes e2e/.output/audit/algeria.<project>.json.
 */
import fs from "node:fs";
import path from "node:path";
import { test, type Page } from "@playwright/test";
import { Pool } from "@neondatabase/serverless";
import { asCustomer, cartWith } from "../support/fixtures";
import { loadTestEnv } from "../support/env";
import { SLUGS } from "../support/data";
import { isValidAlgerianMobile, normalizePhone } from "../../lib/format";
import { Findings, newProjectContext, signInPatiently, type ProjectCtxArgs, type Severity } from "./findings";

const ROOT = path.resolve(__dirname, "..", "..");

type Args = ProjectCtxArgs;

// ------------------------------------------------------------------ helpers

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === ".next" || e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

/** Source hits of a pattern in the storefront code (app, components, lib), as `file:line`. */
function grepSrc(pattern: RegExp, dirs = ["app", "components", "lib"], skip: RegExp = /(^|[\\/])(admin|\(admin\))([\\/]|$)|[\\/]server[\\/]/): string[] {
  const hits: string[] = [];
  for (const d of dirs) {
    const abs = path.join(ROOT, d);
    if (!fs.existsSync(abs)) continue;
    for (const file of walk(abs)) {
      const rel = path.relative(ROOT, file).replace(/\\/g, "/");
      if (skip.test(rel)) continue;
      const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
      lines.forEach((l, i) => {
        if (pattern.test(l)) hits.push(`${rel}:${i + 1}`);
      });
    }
  }
  return hits;
}

async function text(page: Page, route: string): Promise<string> {
  try {
    await page.goto(route, { waitUntil: "load", timeout: 90_000 });
    await page.waitForTimeout(1500);
    return await page.evaluate(() => document.body.innerText);
  } catch {
    return "";
  }
}

// ------------------------------------------------------------------ 1. phone matrix

const PHONE_CASES: { input: string; valid: boolean; why: string }[] = [
  { input: "0550123456", valid: true, why: "05 with 0" },
  { input: "550123456", valid: true, why: "05 without 0" },
  { input: "0660123456", valid: true, why: "06 with 0" },
  { input: "660123456", valid: true, why: "06 without 0" },
  { input: "0770123456", valid: true, why: "07 with 0" },
  { input: "770123456", valid: true, why: "07 without 0" },
  { input: "0550 12 34 56", valid: true, why: "spaces (usual grouping)" },
  { input: "05 50 12 34 56", valid: true, why: "spaces by pairs" },
  { input: "550 12 34 56", valid: true, why: "demo format without 0" },
  { input: "0550-12-34-56", valid: true, why: "dashes" },
  { input: "0550.12.34.56", valid: true, why: "dots" },
  { input: "(0550) 12 34 56", valid: true, why: "parentheses" },
  { input: "+213550123456", valid: true, why: "+213" },
  { input: "+213 550 12 34 56", valid: true, why: "+213 with spaces" },
  { input: "+213 0550 12 34 56", valid: true, why: "+213 followed by the trunk 0 (commonly typed)" },
  { input: "+213 (0) 550 12 34 56", valid: true, why: "+213 (0) notation" },
  { input: "00213550123456", valid: true, why: "00213 international prefix" },
  { input: "00213 550 12 34 56", valid: true, why: "00213 with spaces" },
  { input: "213550123456", valid: true, why: "213 without plus" },
  { input: " 0550123456 ", valid: true, why: "leading and trailing spaces" },
  { input: "٠٥٥٠١٢٣٤٥٦", valid: true, why: "Arabic-Indic digits (an Arabic keyboard)" },
  { input: "021484950", valid: false, why: "Algiers landline 021" },
  { input: "021 48 49 50", valid: false, why: "landline with spaces" },
  { input: "+213 21 48 49 50", valid: false, why: "landline with +213" },
  { input: "0123456789", valid: false, why: "wrong prefix 01" },
  { input: "0450123456", valid: false, why: "wrong prefix 04" },
  { input: "0850123456", valid: false, why: "wrong prefix 08" },
  { input: "55012", valid: false, why: "too short" },
  { input: "055012345", valid: false, why: "one digit short" },
  { input: "05501234567", valid: false, why: "one digit too many" },
  { input: "abcdefghij", valid: false, why: "letters" },
  { input: "+33 6 12 34 56 78", valid: false, why: "French mobile" },
  { input: "", valid: false, why: "empty" },
];

test("phone format acceptance matrix", async ({ browser, contextOptions, viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, locale, timezoneId, baseURL }, testInfo) => {
  const f = new Findings("AP");
  const args: Args = { contextOptions, viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, locale, timezoneId, baseURL };
  const matrix: Record<string, unknown>[] = [];
  try {
    // The client validator and the server schema both use lib/format.ts (phoneSchema = isValidAlgerianMobile + normalizePhone).
    for (const c of PHONE_CASES) {
      const accepted = isValidAlgerianMobile(c.input);
      const normalized = normalizePhone(c.input);
      matrix.push({ input: c.input, expected: c.valid ? "accept" : "refuse", result: accepted ? "accepted" : "refused", normalized, why: c.why });
      if (c.valid && !accepted) {
        const sev: Severity = /Arabic/.test(c.why) ? "low" : /00213|\+213 0|\(0\)/.test(c.why + c.input) ? "medium" : "high";
        f.add(sev, "lib/format.ts isValidAlgerianMobile", `Valid Algerian mobile refused: "${c.input}" (${c.why})`, `normalizePhone -> "${normalized}" (needs 9 digits starting 5, 6 or 7)`);
      }
      if (!c.valid && accepted) f.add("high", "lib/format.ts isValidAlgerianMobile", `Invalid number accepted as an order contact: "${c.input}" (${c.why})`, `normalizePhone -> "${normalized}"`);
    }
    const ok = matrix.filter((m) => (m.expected === "accept") === (m.result === "accepted")).length;
    f.add("info", "lib/format.ts", `Phone matrix: ${ok} of ${PHONE_CASES.length} cases behave as expected.`, "Same function is used by the checkout form and by phoneSchema on the server (lib/contracts/primitives.ts).");

    // The checkout phone field: does the input itself get in the way (type, maxlength, inputmode, autocomplete)?
    const ctx = await newProjectContext(browser, args);
    try {
      const page = await ctx.newPage();
      await cartWith(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
      await page.goto("/commande", { waitUntil: "load", timeout: 90_000 });
      await page.waitForTimeout(1500);
      const field = page.getByLabel(/Num[ée]ro de mobile/).first();
      if (await field.count()) {
        const attrs = await field.evaluate((e) => {
          const i = e as HTMLInputElement;
          return { type: i.type, maxLength: i.maxLength, inputMode: i.inputMode, autocomplete: i.autocomplete, pattern: i.pattern };
        });
        f.extra.checkoutPhoneField = attrs;
        if (attrs.maxLength > 0 && attrs.maxLength < 20) f.add("medium", "/commande", `Phone field maxlength ${attrs.maxLength} blocks "+213 550 12 34 56" style input`, JSON.stringify(attrs));
        if (attrs.type !== "tel") f.add("low", "/commande", `Phone field type is "${attrs.type}", not "tel" (no numeric keypad on phones)`, JSON.stringify(attrs));
        if (attrs.autocomplete !== "tel" && attrs.autocomplete !== "tel-national") f.add("low", "/commande", `Phone field autocomplete is "${attrs.autocomplete}" (autofill from the phone is lost)`, JSON.stringify(attrs));
        // Typing a +213 number: is it kept as typed (the validator, not the field, normalises)?
        await field.fill("+213 550 12 34 56");
        f.extra.checkoutPhoneTyped = await field.inputValue();
      } else {
        f.add("info", "/commande", "Phone field not found (label 'Numéro de mobile'): UI attribute check skipped", "");
      }
    } finally {
      await ctx.close();
    }
  } finally {
    f.extra.phoneMatrix = matrix;
    await f.flush("algeria-phones", testInfo);
  }
});

// ------------------------------------------------------------------ 2. Algiers time under another browser time zone

const TIME_TOKEN = /\b\d{1,2}\s?(?:h|:)\s?\d{2}\b/g;
const DATE_TOKEN = /\b\d{1,2}\s(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre)(?:\s\d{4})?\b/gi;

test("dates and times are Algiers time whatever the browser time zone", async ({ browser, contextOptions, viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, locale, baseURL }, testInfo) => {
  test.setTimeout(420_000);
  const f = new Findings("AT");
  const zones = ["Africa/Algiers", "Pacific/Auckland"];
  const tokens: Record<string, Record<string, string[]>> = {};
  const signed = await signInPatiently(browser, (b) => asCustomer(b));
  const state = await signed.storageState();
  await signed.close();
  try {
    for (const tz of zones) {
      const ctx = await newProjectContext(browser, { contextOptions, viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, locale, timezoneId: tz, baseURL }, { storageState: state });
      try {
        const page = await ctx.newPage();
        const browserOffset = await (async () => {
          await page.goto("/", { waitUntil: "load", timeout: 90_000 });
          return page.evaluate(() => `${Intl.DateTimeFormat().resolvedOptions().timeZone} offset ${-new Date().getTimezoneOffset()} min`);
        })();
        tokens[tz] = { _browser: [browserOffset] };
        const orderPage = await text(page, "/compte/commandes");
        const ids = Array.from(new Set(orderPage.match(/LD-\d{5}/g) ?? [])).slice(0, 2);
        const pages: [string, string][] = [["/compte/commandes", orderPage], ["/", await text(page, "/")], ["/compte", await text(page, "/compte")]];
        for (const id of ids) pages.push([`/suivi?id=${id}`, await text(page, `/suivi?id=${id}`)]);
        // Footer hours are rendered on every page; read them from the home page.
        for (const [route, body] of pages) tokens[tz][route] = [...(body.match(TIME_TOKEN) ?? []), ...(body.match(DATE_TOKEN) ?? [])].map((s) => s.replace(/\s/g, ""));
      } finally {
        await ctx.close();
      }
    }
    f.extra.tokensByTimezone = tokens;
    const base = tokens["Africa/Algiers"];
    for (const tz of zones.slice(1)) {
      for (const route of Object.keys(base)) {
        if (route === "_browser") continue;
        const a = Array.from(new Set(base[route])).sort();
        const b = Array.from(new Set(tokens[tz][route] ?? [])).sort();
        if (a.join("|") !== b.join("|")) {
          f.add("high", route, `Date or time text changes with the browser time zone (${tz} vs Africa/Algiers)`, `Algiers: ${a.slice(0, 8).join(", ")} || ${tz}: ${b.slice(0, 8).join(", ")}`);
        }
      }
    }
    const total = Object.values(base).reduce((n, v) => n + v.length, 0);
    f.add("info", "all", `Time-zone comparison: ${Object.keys(base).length - 1} pages, ${total} date/time tokens read under ${zones.join(", ")}; differences are reported as findings.`, `Browser check: ${zones.map((z) => tokens[z]?._browser?.[0]).join(" | ")}`);
    if (total === 0) f.add("medium", "audit", "No date or time token was found on the audited pages (no seeded orders for the demo customer?), so the check is inconclusive.", "");
    // Source-level: no Intl or toLocale* formatting in storefront code.
    const intl = grepSrc(/\bIntl\.|\.toLocale(Date|Time)?String\(|toLocaleDateString|toLocaleTimeString/, ["app", "components", "lib"], /(^|\/)lib\/format\.ts$|(^|\/)(admin|\(admin\))(\/|$)/).filter((h) => !/lib\/format\.ts/.test(h));
    if (intl.length) f.add("medium", "source", `${intl.length} uses of Intl or toLocale* outside lib/format.ts (follow the browser locale and time zone)`, intl.slice(0, 8).join(", "));
    else f.add("info", "source", "No Intl or toLocale* formatting in the storefront code (lib/format.ts only mentions them in a comment).", "");
  } finally {
    await f.flush("algeria-timezone", testInfo);
  }
});

// ------------------------------------------------------------------ 3. price formatting and wrapping at 320 px

test("price formatting and no wrapping of prices and phones at 320 px", async ({ browser, contextOptions, userAgent, hasTouch, deviceScaleFactor, locale, timezoneId, baseURL }, testInfo) => {
  test.setTimeout(300_000);
  const f = new Findings("AW");
  const signed = await signInPatiently(browser, (b) => asCustomer(b));
  const state = await signed.storageState();
  await signed.close();
  const ctx = await newProjectContext(
    browser,
    { contextOptions, viewport: { width: 320, height: 640 }, userAgent, isMobile: true, hasTouch, deviceScaleFactor, locale, timezoneId, baseURL },
    { storageState: state },
  );
  const samples: Record<string, string[]> = {};
  try {
    const page = await ctx.newPage();
    const routes: { path: string; cart?: boolean }[] = [
      { path: "/" },
      { path: "/menu" },
      { path: `/menu/${SLUGS.rechta}` },
      { path: `/menu/${SLUGS.makrout}` },
      { path: "/panier", cart: true },
      { path: "/commande", cart: true },
      { path: "/compte" },
      { path: "/compte/commandes" },
      { path: "/favoris" },
      { path: "/connexion" },
    ];
    for (const r of routes) {
      if (r.cart) await cartWith(page, [{ slug: SLUGS.rechta, quantity: 2 }, { slug: SLUGS.boureks, quantity: 1 }]);
      await page.goto(r.path, { waitUntil: "load", timeout: 90_000 }).catch(() => undefined);
      await page.waitForTimeout(1800);
      const res = await page.evaluate(() => {
        const PRICE = /\d{1,3}(?:[    ]\d{3})*[    ]?DA\b|\bDZD\b|\bDA\s?\d/g;
        const PHONE = /(?:\+213|00213|0)?[  ]?[567]\d{2}(?:[  .-]?\d{2}){3}\b|\b0\d{2}(?:[  .-]\d{2}){3}\b/g;
        const out: { kind: string; text: string; lines: number; sep: string; nowrap: boolean; decimals: boolean }[] = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n: Node | null;
        while ((n = walker.nextNode())) {
          const t = n.textContent ?? "";
          const el = n.parentElement;
          if (!el || !t.trim() || el.closest("script,style,noscript")) continue;
          const cs = getComputedStyle(el);
          if (cs.display === "none" || cs.visibility === "hidden" || el.getBoundingClientRect().width < 1) continue;
          for (const [kind, re] of [["price", PRICE], ["phone", PHONE]] as const) {
            re.lastIndex = 0;
            let m: RegExpExecArray | null;
            while ((m = re.exec(t))) {
              const range = document.createRange();
              range.setStart(n, m.index);
              range.setEnd(n, m.index + m[0].length);
              const tops = new Set(Array.from(range.getClientRects()).filter((r) => r.width > 0).map((r) => Math.round(r.top / 4)));
              const sepMatch = /\d([    ])\d{3}/.exec(m[0]);
              out.push({
                kind,
                text: m[0],
                lines: tops.size,
                sep: sepMatch ? `U+${sepMatch[1].charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}` : "",
                nowrap: /nowrap|pre/.test(cs.whiteSpace),
                decimals: /\d[.,]\d{2}\s?DA/.test(t),
              });
            }
          }
        }
        return out;
      });
      samples[r.path] = res.slice(0, 6).map((x) => `${x.kind}:${x.text.replace(/ /g, "<nbsp>").replace(/ /g, "<nnbsp>")}`);
      for (const x of res) {
        const shown = x.text.replace(/ /g, "<nbsp>").replace(/ /g, "<nnbsp>");
        if (x.lines > 1) f.add("high", `${r.path} @320px`, `A ${x.kind} wraps over ${x.lines} lines: "${shown}"`, `nowrap: ${x.nowrap}`);
        if (x.kind === "price" && x.sep === "U+0020") f.add("medium", `${r.path} @320px`, `Price grouped with a plain space (can break across lines): "${shown}"`, "CLAUDE.md requires NBSP grouping");
        if (x.kind === "price" && x.sep === "U+202F") f.add("low", `${r.path}`, `Price grouped with a narrow NBSP (U+202F), not NBSP as documented: "${shown}"`, "");
        if (x.decimals) f.add("low", `${r.path}`, `Price with decimals: "${shown}" (dinars are shown without decimals elsewhere)`, "");
        if (x.kind === "price" && /DZD/.test(x.text)) f.add("low", `${r.path}`, `Price uses "DZD" instead of "DA": "${shown}"`, "");
      }
      // Whole-page horizontal overflow at 320 px (known cases: TODO.md #29).
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) f.add("medium", `${r.path} @320px`, `Horizontal page overflow of ${overflow}px`, "");
    }
    const priceCount = Object.values(samples).reduce((n, v) => n + v.filter((s) => s.startsWith("price")).length, 0);
    f.add("info", "all", `Checked prices and phone numbers on ${routes.length} routes at 320 px; ${priceCount} price samples listed in extra.samples. Wrapping and grouping problems are reported as findings.`, "");
  } finally {
    f.extra.samples = samples;
    await ctx.close();
    await f.flush("algeria-wrapping", testInfo);
  }
});

// ------------------------------------------------------------------ 4. gaps, each verified against the UI or the source

test("recorded gaps for the owner, verified", async ({ browser, contextOptions, viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, locale, timezoneId, baseURL }, testInfo) => {
  test.setTimeout(300_000);
  const f = new Findings("AG");
  const args: Args = { contextOptions, viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, locale, timezoneId, baseURL };
  const ctx = await newProjectContext(browser, args);
  const evidence: Record<string, unknown> = {};
  try {
    const page = await ctx.newPage();
    const bodies: Record<string, string> = {};
    for (const r of ["/", "/menu", "/connexion"]) bodies[r] = await text(page, r);
    await cartWith(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
    bodies["/commande"] = await text(page, "/commande");
    const all = Object.values(bodies).join("\n");

    // --- Arabic / RTL
    await page.goto("/", { waitUntil: "load" });
    const html = await page.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir || "(none)", arabicText: /[؀-ۿ]/.test(document.body.innerText), hreflang: document.querySelectorAll('link[rel="alternate"][hreflang]').length }));
    const langSwitch = await page.locator('[aria-label*="angue" i], [aria-label*="language" i], a[hreflang], button:has-text("العربية")').count();
    evidence.language = { ...html, langSwitch };
    if (html.lang === "fr" && !html.arabicText && langSwitch === 0) f.add("medium", "/", `No Arabic or Darija and no RTL: <html lang="${html.lang}" dir=${html.dir}>, no Arabic character on the home page, no language switch`, `TODO.md #31. ${JSON.stringify(html)}`);

    // --- Payment
    const pay = bodies["/commande"];
    const payMethods = /CIB|Edahabia|BaridiMob|Baridi|CCP|carte bancaire|paiement en ligne|Satim/i.exec(pay);
    const cod = /esp[èe]ces|Paiement (à|a) la livraison/i.test(pay);
    const tpe = /TPE|terminal de paiement|carte (à|a) la livraison/i.test(pay);
    evidence.payment = { onlineMethodsMentioned: payMethods?.[0] ?? null, cashOnDelivery: cod, cardOnDelivery: tpe };
    f.add("info", "/commande", `Payment: cash on delivery only (${cod ? "cash mentioned" : "cash not found"}), no CIB, Edahabia or BaridiMob, no card-on-delivery (TPE) option`, `Checked text of /commande; match: ${payMethods?.[0] ?? "none"}. By owner decision (decision log).`);
    const payHits = grepSrc(/CIB|Edahabia|BaridiMob|Satim/i);
    evidence.paymentSourceHits = payHits;

    // --- Ramadan and holidays
    const ramadanUi = /ramadan|iftar|sohour|suhoor|a[ïi]d|jour f[ée]ri[ée]|f[êe]te nationale/i.exec(all)?.[0] ?? null;
    const ramadanSrc = grepSrc(/ramadan|iftar|sohour|f[ée]ri[ée]|holiday/i, ["app", "components", "lib", "db"], /(^|\/)(admin|\(admin\))(\/|$)/);
    evidence.ramadan = { ui: ramadanUi, source: ramadanSrc.slice(0, 8) };
    if (!ramadanUi && ramadanSrc.length === 0) {
      f.add("low", "/ (hours, footer)", "No Ramadan mode (iftar/sohour hours, special menu or opening times) and no holiday-aware hours: opening hours are a weekly schedule plus manual whole-day closures", "lib/contracts/opening-hours.ts: 'Closures: whole days (YYYY-MM-DD, Algiers)'. No mention of Ramadan or public holidays in UI or code. TODO.md #31.");
    }

    // --- Delivery zones
    const zoneOptions = await (async () => {
      await page.goto("/commande", { waitUntil: "load" });
      await page.waitForTimeout(1500);
      const sel = page.getByLabel("Commune").first();
      if (!(await sel.count())) return [] as string[];
      return (await sel.locator("option").allTextContents()).map((s) => s.trim()).filter(Boolean);
    })();
    evidence.zoneOptions = zoneOptions;
    let zoneRows: unknown[] = [];
    try {
      const { vars } = loadTestEnv();
      const pool = new Pool({ connectionString: vars.DATABASE_URL_UNPOOLED || vars.DATABASE_URL, max: 1 });
      zoneRows = (await pool.query("select name, active, fee, eta_min, eta_max from delivery_zones order by sort")).rows;
      await pool.end();
    } catch {
      /* DB not readable from here: the UI list is enough */
    }
    evidence.zonesInDatabase = zoneRows;
    const realOptions = zoneOptions.filter((o) => !/^(choisir|s[ée]lectionn|—|-)/i.test(o));
    f.add("medium", "/commande", `Delivery limited to ${realOptions.length} communes (${realOptions.join(", ")}); no free-text commune, no other wilaya, no "prévenez-moi" path for an uncovered address`, `Zones in the database: ${zoneRows.length}. Zones are editable in /admin but an uncovered customer simply cannot order. TODO.md #31.`);

    // --- Address: landmark, map pin, geolocation
    const labels = await page.locator("label").allTextContents();
    const hasLandmark = labels.some((l) => /rep[èe]re|landmark|pr[èe]s de|en face/i.test(l)) || /point de rep[èe]re|en face de|pr[èe]s de/i.test(await page.locator("textarea, input").evaluateAll((els) => els.map((e) => (e as HTMLInputElement).placeholder).join(" | ")));
    const hasGeo = (await page.getByRole("button", { name: /ma position|localis|g[ée]olocalis|position actuelle/i }).count()) > 0;
    const hasPin = (await page.locator('[class*="maplibre"], [class*="mapbox"], canvas').count()) > 0;
    const geoSrc = grepSrc(/navigator\.geolocation|getCurrentPosition|watchPosition/, ["app", "components"], /(^|\/)(admin|\(admin\))(\/|$)|courier|Courier/i);
    evidence.address = { fieldLabels: labels.map((l) => l.trim()).filter(Boolean).slice(0, 20), hasLandmark, hasGeo, hasPin, geolocationInStorefront: geoSrc };
    f.add(hasLandmark ? "info" : "medium", "/commande", `Address form has no landmark ("point de repère") field${hasLandmark ? "-like label" : ""}, ${hasGeo ? "has" : "no"} "use my location", ${hasPin ? "has" : "no"} map pin. Fields: ${labels.map((l) => l.trim()).filter(Boolean).slice(0, 10).join("; ")}`, `Storefront geolocation calls: ${geoSrc.length ? geoSrc.join(", ") : "none"} (the only GPS in the app is the courier's). Free-text "Instructions" may be used for a landmark. TODO.md #31.`);

    // --- WhatsApp
    const wa: Record<string, string[]> = {};
    for (const r of ["/", "/menu", "/commande", "/connexion"]) {
      await page.goto(r, { waitUntil: "load" }).catch(() => undefined);
      await page.waitForTimeout(800);
      wa[r] = await page.locator('a[href*="wa.me"], a[href*="whatsapp"]').evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).href));
    }
    const waSrc = grepSrc(/wa\.me|whatsapp/i);
    evidence.whatsapp = { renderedLinks: wa, source: waSrc.slice(0, 10) };
    const waShown = Object.entries(wa).filter(([, v]) => v.length).map(([k]) => k);
    f.add("low", "storefront", `WhatsApp is not an ordering or sharing channel: contact link on ${waShown.length ? waShown.join(", ") : "none of the audited public pages"} (account page and mobile home per the code), no "commander par WhatsApp", no share-order or share-dish button`, `Source: ${waSrc.slice(0, 5).join(", ") || "none"}. TODO.md #31.`);

    // --- Unreliable data: offline cart, retry, low bandwidth
    await page.goto("/menu", { waitUntil: "load" });
    await page.waitForTimeout(1500);
    const net = await page.evaluate(async () => {
      const regs = "serviceWorker" in navigator ? (await navigator.serviceWorker.getRegistrations()).length : -1;
      const res = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const bytes = res.reduce((n, r) => n + (r.transferSize || 0), 0);
      const imgs = res.filter((r) => r.initiatorType === "img" || /\/_next\/image/.test(r.name));
      return { serviceWorkers: regs, manifest: !!document.querySelector('link[rel="manifest"]'), transferKB: Math.round(bytes / 1024), images: imgs.length, imageKB: Math.round(imgs.reduce((n, r) => n + (r.transferSize || 0), 0) / 1024), saveDataHandling: "connection" in navigator };
    });
    evidence.network = net;
    await ctx.setOffline(true);
    const addBtn = page.getByRole("button", { name: /^Ajouter /i }).first();
    let offlineResult = "no add button found";
    if (await addBtn.count()) {
      await addBtn.click({ timeout: 4000 }).catch(() => undefined);
      await page.waitForTimeout(600);
      offlineResult = await page.evaluate(() => (localStorage.getItem("ladentelle:v2") ?? "").includes("slug") ? "cart kept in localStorage while offline" : "cart not updated");
    }
    const link = page.locator('a[href="/panier"]').first();
    let navOffline = "n/a";
    if (await link.count()) {
      await link.click({ timeout: 4000 }).catch(() => undefined);
      await page.waitForTimeout(1500);
      navOffline = await page.evaluate(() => `${location.pathname}; body: ${document.body.innerText.replace(/\s+/g, " ").slice(0, 140)}`);
    }
    const offlineBanner = await page.getByText(/hors ligne|pas de connexion|connexion perdue|r[ée]essayer/i).count();
    await ctx.setOffline(false);
    evidence.offline = { addToCartOffline: offlineResult, navigateOffline: navOffline, offlineBanner };
    f.add(
      "low",
      "storefront",
      `Unreliable mobile data: ${net.serviceWorkers > 0 ? "service worker present" : "no service worker"}, ${net.manifest ? "web manifest present" : "no web manifest (no installable app)"}, ${offlineBanner ? "an offline/retry message exists" : "no offline or retry message"}. /menu transfers ${net.transferKB} KB (${net.images} images, ${net.imageKB} KB).`,
      `Offline: ${offlineResult}; navigation to /panier offline: ${navOffline}. The cart does survive offline because it is in localStorage. TODO.md #31.`,
    );
    if (net.transferKB > 1500) f.add("low", "/menu", `/menu transfers ${net.transferKB} KB on first load in dev (images ${net.imageKB} KB): heavy for 3G; check on a production build`, "dev server numbers are inflated (unminified JS)");

    // --- Hours
    const hours = /(\d{1,2}\s?[h:]\s?\d{2}).{0,20}(\d{1,2}\s?[h:]\s?\d{2})/.exec(bodies["/"])?.[0] ?? "";
    evidence.hoursText = hours;
    f.add("info", "/ (footer)", "Hours come from a weekly schedule + whole-day closures in the database (settings); there is no Friday-prayer, Ramadan or holiday template, and the closed banner copy is generic.", `hours text found: ${hours || "(not in the home text)"}`);
  } finally {
    await ctx.setOffline(false).catch(() => undefined);
    f.extra.evidence = evidence;
    await ctx.close();
    await f.flush("algeria-gaps", testInfo);
  }
});
