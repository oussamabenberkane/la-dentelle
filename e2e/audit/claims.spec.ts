/**
 * AUDIT 2: things that cannot be real (TEST_PLAN B5).
 *
 * For every claim, number and badge the UI makes, the spec (a) confirms in the rendered pages where it shows,
 * (b) greps the source to find what backs it (a database field, a setting, or a hardcoded string), and
 * (c) compares the promised delivery ETA with the real timestamps of the seeded orders (read-only SELECT).
 * Findings never fail the test. Writes e2e/.output/audit/claims.<project>.json.
 */
import fs from "node:fs";
import path from "node:path";
import { test, type Page } from "@playwright/test";
import { Pool } from "@neondatabase/serverless";
import { asCustomer, cartWith } from "../support/fixtures";
import { loadTestEnv } from "../support/env";
import { SLUGS } from "../support/data";
import { Findings, newProjectContext, signInPatiently, type ProjectCtxArgs, type Severity } from "./findings";

const ROOT = path.resolve(__dirname, "..", "..");

/** A source line that proves how a claim is produced. `pattern` must appear in `file`. */
interface Hint {
  file: string;
  pattern: RegExp;
}

interface Claim {
  id: string;
  label: string;
  /** Text as rendered. */
  ui: RegExp;
  /** Routes to read for the runtime check. */
  routes: string[];
  /** "hardcoded": string literal in code. "setting"/"db": value read from a field, source hints show which. */
  backing: "hardcoded" | "seeded-content" | "setting" | "db";
  hints: Hint[];
  severity: Severity;
  note: string;
}

const CLAIMS: Claim[] = [
  {
    id: "isotherm-65",
    label: "Caisson isotherme 65°C",
    ui: /Caisson isotherme 65\s*°C/,
    routes: [`/menu/${SLUGS.rechta}`, `/menu/${SLUGS.boureks}`],
    backing: "hardcoded",
    hints: [{ file: "app/(shop)/menu/[slug]/page.tsx", pattern: /Caisson isotherme 65°C/ }],
    severity: "medium",
    note: "Same literal on every product page. No order, zone or kitchen field records a temperature or a thermal box. Owner to confirm it is true of the delivery bags in use, or edit it.",
  },
  {
    id: "isotherm-seal-home",
    label: "Seeded home content: sealed under thermal cover at 65°C / Emballage isotherme scellé 65°C",
    ui: /(isotherme scell[ée]|cloche thermique)[^.]{0,30}65\s*°C|65\s*°C/,
    routes: ["/"],
    backing: "seeded-content",
    hints: [{ file: "db/seed/data/content.ts", pattern: /isotherme scellé 65°C/ }],
    severity: "low",
    note: "Editable in the admin (home content), so the owner can change it; still a claim with no data behind it.",
  },
  {
    id: "isotherm-cart",
    label: "Emballage isotherme thermorégulé (cart summary)",
    ui: /Emballage isotherme thermor[ée]gul[ée]/,
    routes: ["/panier"],
    backing: "hardcoded",
    hints: [{ file: "components/cart/CartParts.tsx", pattern: /Emballage isotherme thermorégulé/ }],
    severity: "medium",
    note: "A line of the cart summary that reads like a priced option but is a constant; nothing in the quote or the order stores a packaging choice.",
  },
  {
    id: "halal",
    label: "Viandes 100% halal / Traçabilité intégrale",
    ui: /Viandes 100% halal|Tra[çc]abilit[ée] int[ée]grale/,
    routes: [`/menu/${SLUGS.rechta}`],
    backing: "hardcoded",
    hints: [
      { file: "app/(shop)/menu/[slug]/page.tsx", pattern: /Viandes 100% halal/ },
      { file: "app/(shop)/menu/[slug]/page.tsx", pattern: /Traçabilité intégrale/ },
    ],
    severity: "high",
    note: "A religious and legal assurance shown on every product, including desserts and drinks. The per-product `halal` label is data (db/seed/data/products.ts labels), but this banner is not tied to it and nothing records supplier or traceability data. Owner must confirm or reword.",
  },
  {
    id: "halal-label",
    label: "Label '100% Halal Certifié' (per-product label)",
    ui: /100% Halal Certifi[ée]/,
    routes: [`/menu/${SLUGS.rechta}`, "/menu"],
    backing: "db",
    hints: [{ file: "db/seed/data/catalogue.ts", pattern: /100% Halal Certifié/ }],
    severity: "medium",
    note: "A label row in the catalogue ('Certifié' implies a certificate). Data-backed, editable in the admin, but no certificate field or document exists.",
  },
  {
    id: "receipt",
    label: "Reçu officiel délivré sur place",
    ui: /Re[çc]u officiel d[ée]livr[ée] sur place/,
    routes: ["/commande"],
    backing: "hardcoded",
    hints: [{ file: "components/checkout/CheckoutView.tsx", pattern: /Reçu officiel délivré sur place/ }],
    severity: "medium",
    note: "No receipt feature exists: no receipt number, no print/PDF for the customer, no fiscal fields (NIF, RC, TVA) in the schema.",
  },
  {
    id: "fast-delivery",
    label: "Livraison rapide · 35–50 min (before a commune is chosen)",
    ui: /Livraison rapide\s*[·•-]\s*\d+\s*[–-]\s*\d+\s*min/,
    routes: ["/commande"],
    backing: "hardcoded",
    hints: [{ file: "components/checkout/CheckoutView.tsx", pattern: /"35–50 min"/ }],
    severity: "low",
    note: "Constant used until a commune is picked; afterwards the zone ETA (delivery_zones.eta_min / eta_max) replaces it. The two can disagree (see the ETA comparison below).",
  },
  {
    id: "zone-eta",
    label: "ETA after choosing a commune",
    ui: /\d+\s*[–-]\s*\d+\s*min/,
    routes: ["/commande"],
    backing: "db",
    hints: [
      { file: "components/home/DeliveryEstimator.tsx", pattern: /etaLabel/ },
      { file: "db/schema/delivery.ts", pattern: /etaMin: integer\("eta_min"\)/ },
    ],
    severity: "info",
    note: "Zone ETA is a manually set window per zone; it is not computed from kitchen load, distance or recent delivery times.",
  },
  {
    id: "express-menu",
    label: "Livraison isotherme express Alger & Hydra (menu header)",
    ui: /Livraison isotherme express/,
    routes: ["/menu"],
    backing: "hardcoded",
    hints: [{ file: "app/(shop)/menu/page.tsx", pattern: /Livraison isotherme express/ }],
    severity: "low",
    note: "Marketing line; 'express' and the covered area are fixed in code while zones are editable in the admin.",
  },
  {
    id: "salons",
    label: "Salons privés & réceptions + maître d'hôtel phone",
    ui: /Salons priv[ée]s|ma[iî]tre d.h[ôo]tel/,
    routes: ["/", "/commande", "/compte"],
    backing: "setting",
    hints: [
      { file: "components/layout/SiteFooter.tsx", pattern: /Salons privés &amp; réceptions/ },
      { file: "components/checkout/CheckoutView.tsx", pattern: /restaurant\.conciergePhone \?\? restaurant\.phone/ },
      { file: "components/account/AccountView.tsx", pattern: /salon mauresque est privatisable/ },
    ],
    severity: "low",
    note: "The phone number is a setting (settings.concierge_phone, editable); the offer itself (private lounge, booking, 'salon mauresque') is hardcoded copy and no booking path exists in the app. Verify the venue really offers it.",
  },
  {
    id: "chef-pairing",
    label: "Accord du chef",
    ui: /Accord du chef/,
    routes: [`/menu/${SLUGS.rechta}`],
    backing: "db",
    hints: [
      { file: "app/(shop)/menu/[slug]/page.tsx", pattern: /product\.pairing/ },
      { file: "db/schema/catalogue.ts", pattern: /pairing: text\("pairing"\)/ },
    ],
    severity: "info",
    note: "Heading is hardcoded, text is the editable `products.pairing` ('Accompagnement conseillé' in the admin). Not a chef-curated recommendation unless the owner fills it in as such; it also feeds cart lines as a subtitle.",
  },
  {
    id: "prep-time",
    label: "Preparation time on cards and product page",
    ui: /\b\d{1,3} min\b/,
    routes: ["/menu", `/menu/${SLUGS.rechta}`],
    backing: "db",
    hints: [
      { file: "components/product/ProductCard.tsx", pattern: /product\.prepMinutes/ },
      { file: "db/schema/catalogue.ts", pattern: /prepMinutes: integer\("prep_minutes"\)\.notNull\(\)\.default\(15\)/ },
    ],
    severity: "info",
    note: "Backed by products.prep_minutes (default 15), but the value is a static guess per dish: it is not used in the delivery ETA, not adjusted by the kitchen queue, and does not appear in the tracking flow.",
  },
  {
    id: "servings",
    label: "Servings ('1 personne', '4 portions')",
    ui: /\b\d+\s*(personnes?|portions?|pi[èe]ces?)\b/i,
    routes: [`/menu/${SLUGS.rechta}`],
    backing: "db",
    hints: [
      { file: "app/(shop)/menu/[slug]/page.tsx", pattern: /product\.serves/ },
      { file: "db/schema/catalogue.ts", pattern: /serves: text\("serves"\)/ },
    ],
    severity: "info",
    note: "Free text (`products.serves`, `products.unit`). Not numeric, so it cannot drive quantity advice or kitchen portions; the cart can repeat it twice (TODO.md #21).",
  },
  {
    id: "popularity",
    label: "Popularity ('Best-Seller' badge and the 'Accords suggérés' ordering)",
    ui: /Best-Seller/,
    routes: ["/menu", "/"],
    backing: "db",
    hints: [
      { file: "components/product/ProductCard.tsx", pattern: /Best-Seller/ },
      { file: "db/schema/catalogue.ts", pattern: /popularityBaseline: integer\("popularity_baseline"\)/ },
      { file: "lib/catalogue.ts", pattern: /most popular/ },
    ],
    severity: "low",
    note: "'Best-Seller' is a free-text `products.badge` set by hand, not computed from sales. The ordering behind 'Accords suggérés' uses baseline + 30-day sales, so it is data-backed but starts from an invented seed value.",
  },
  {
    id: "live-tracking",
    label: "Suivez votre livreur en direct",
    ui: /Suivez votre livreur en direct|livreur sur la carte, en direct/,
    routes: ["/connexion"],
    backing: "hardcoded",
    hints: [
      { file: "components/checkout/ConfirmationView.tsx", pattern: /Suivez votre livreur en direct/ },
      { file: "components/auth/AuthScreen.tsx", pattern: /Votre livreur sur la carte, en direct/ },
    ],
    severity: "low",
    note: "The promise is real only while a courier posts GPS positions (POST /api/courier/position) from the courier screen. Before pickup, with no courier or when the map key is empty, tracking shows a static map or status only. MapTiler key is empty in the test env, so the live map cannot be verified here.",
  },
  {
    id: "email-promise",
    label: "'Il vous a aussi été envoyé par email' (confirmation)",
    ui: /envoy[ée] par email/,
    routes: ["/commande/confirmation"],
    backing: "setting",
    hints: [{ file: "components/checkout/ConfirmationView.tsx", pattern: /order\.email \? " Il vous a aussi été envoyé par email\."/ }],
    severity: "low",
    note: "Shown whenever the order has an email, independently of whether a send succeeded (Resend key is optional and the send is post-response). The sentence is true only if RESEND_API_KEY is configured and delivery succeeded.",
  },
];

function lineOf(file: string, pattern: RegExp): number | null {
  const abs = path.join(ROOT, file);
  if (!fs.existsSync(abs)) return null;
  const lines = fs.readFileSync(abs, "utf8").split(/\r?\n/);
  const i = lines.findIndex((l) => pattern.test(l));
  return i < 0 ? null : i + 1;
}

async function pageText(page: Page, route: string): Promise<string> {
  try {
    await page.goto(route, { waitUntil: "load", timeout: 90_000 });
    await page.waitForTimeout(1500);
    return await page.evaluate(() => document.body.innerText);
  } catch {
    return "";
  }
}

test("claims the system cannot back", async ({ browser, contextOptions, viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, locale, timezoneId, baseURL }, testInfo) => {
  test.setTimeout(420_000);
  const f = new Findings("CL");
  const args: ProjectCtxArgs = { contextOptions, viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, locale, timezoneId, baseURL };
  const ctx = await newProjectContext(browser, args);
  const trace: Record<string, unknown>[] = [];
  try {
    const page = await ctx.newPage();
    // 1. Rendered text of the pages that carry claims (cart filled for /panier and /commande).
    const texts = new Map<string, string>();
    const routes = Array.from(new Set(CLAIMS.flatMap((c) => c.routes)));
    for (const r of routes) {
      if (r === "/panier" || r === "/commande") await cartWith(page, [{ slug: SLUGS.rechta, quantity: 2 }]);
      texts.set(r, await pageText(page, r));
    }
    // Customer-only copy (account page).
    const signed = await signInPatiently(browser, (b) => asCustomer(b));
    const state = await signed.storageState();
    await signed.close();
    const cctx = await newProjectContext(browser, args, { storageState: state });
    const cpage = await cctx.newPage();
    texts.set("/compte", await pageText(cpage, "/compte"));
    await cctx.close();

    // 2. Trace every claim.
    for (const c of CLAIMS) {
      const seenOn = c.routes.filter((r) => c.ui.test(texts.get(r) ?? ""));
      const hintResults = c.hints.map((h) => ({ file: h.file, line: lineOf(h.file, h.pattern) }));
      const missing = hintResults.filter((h) => h.line === null);
      const where = hintResults.filter((h) => h.line !== null).map((h) => `${h.file}:${h.line}`).join(", ");
      trace.push({ id: c.id, claim: c.label, backing: c.backing, shownOn: seenOn, source: where, note: c.note });
      if (seenOn.length === 0) {
        f.add("info", c.routes.join(", "), `Claim not found in the rendered pages (may be conditional): ${c.label}`, `source: ${where || "not located"}`);
        continue;
      }
      if (missing.length) f.add("info", "audit", `Source hint no longer matches for claim "${c.label}" (code moved?)`, missing.map((m) => m.file).join(", "));
      const tag = c.backing === "hardcoded" ? "HARDCODED" : c.backing === "seeded-content" ? "SEEDED CONTENT" : c.backing === "setting" ? "PARTLY A SETTING" : "DATABASE FIELD";
      f.add(c.severity, seenOn.join(", "), `${tag}: ${c.label}`, `${c.note} Source: ${where || "not located"}. Related: TODO.md #30.`);
    }

    // 3. Every number on the product page traced: the page shows only these data-backed numbers plus the two constants above.
    f.add("info", `/menu/${SLUGS.rechta}`, "Numbers on a product page: price (products.price), prep minutes (products.prep_minutes), serves (products.serves, free text). No rating, review count or stock figure is shown (rating/reviews are hidden in v1 per ProductEditor).", "components/admin/views/ProductEditor.tsx: 'every product field except rating/reviews (hidden in v1)'");

    // 4. Promised versus delivered: zone ETA windows against the real durations of seeded/delivered orders.
    await compareEta(f);

    // 5. Promised versus delivered: tracking, receipts and e-mails, from the code paths.
    f.add("info", "/suivi", "Tracking with an idle courier: the live map depends on POST /api/courier/position posts; with none the page shows status and the static map. 'En direct' is a promise on the confirmation page and the sign-in page, not a state the order carries.", "components/tracking/TrackingMap.tsx: 'Carte en direct indisponible sur cet appareil.'");
    f.add("medium", "/commande", "'Reçu officiel délivré sur place' and the e-mail promise are both unbacked by a stored artefact: orders have no receipt number or document, and confirmation e-mails are sent only when an address exists and Resend is configured.", "db/schema/orders.ts has no receipt fields; lib/server/email");
  } finally {
    f.extra.claims = trace;
    await f.flush("claims", testInfo);
  }
});

async function compareEta(f: Findings): Promise<void> {
  let pool: Pool | null = null;
  try {
    const { vars } = loadTestEnv();
    pool = new Pool({ connectionString: vars.DATABASE_URL_UNPOOLED || vars.DATABASE_URL, max: 1 });
    const zones = (await pool.query("select name, eta_min, eta_max, fee, active from delivery_zones order by sort")).rows as { name: string; eta_min: number; eta_max: number; fee: number; active: boolean }[];
    const orders = (await pool.query(
      `select id, status, commune_name, created_at, confirmed_at, ready_at, picked_up_at, delivered_at, eta_at,
              extract(epoch from (delivered_at - created_at))/60 as total_min
         from orders where delivered_at is not null order by created_at desc limit 40`,
    )).rows as { id: string; status: string; commune_name: string; created_at: Date; eta_at: Date | null; delivered_at: Date; total_min: string }[];
    f.extra.zones = zones;
    f.extra.deliveredOrders = orders.map((o) => ({ id: o.id, commune: o.commune_name, minutes: Math.round(Number(o.total_min)), etaPromisedMin: o.eta_at ? Math.round((+o.eta_at - +o.created_at) / 60000) : null }));
    if (orders.length === 0) {
      f.add("info", "orders", "No delivered orders in the database: ETA promise could not be compared with reality.", "");
      return;
    }
    let late = 0;
    let absurd = 0;
    const lines: string[] = [];
    for (const o of orders) {
      const zone = zones.find((z) => z.name === o.commune_name);
      const mins = Math.round(Number(o.total_min));
      if (zone && mins > zone.eta_max) {
        late++;
        lines.push(`${o.id} ${o.commune_name}: ${mins} min vs promised ${zone.eta_min}–${zone.eta_max}`);
      }
      if (mins > 240 || mins < 1) absurd++;
    }
    const sum = (orders.length - late);
    f.add(
      late > orders.length / 2 ? "medium" : "info",
      "orders vs delivery_zones",
      `ETA promised vs real: ${late} of ${orders.length} delivered orders took longer than the zone's maximum ETA (${sum} within the window).`,
      lines.slice(0, 8).join("; ") || "all within the window",
    );
    if (absurd) f.add("low", "orders", `${absurd} delivered orders have an implausible duration (under 1 min or over 4 h): seeded timestamps, not real deliveries.`, "Seeded history is demo data; do not read real service levels from it.");
    const withEta = orders.filter((o) => o.eta_at);
    const staff = withEta.filter((o) => Math.abs(+o.eta_at! - +o.delivered_at) > 15 * 60_000).length;
    if (withEta.length) f.add("info", "orders.eta_at", `The ETA stored at acceptance (eta_at, set by staff in minutes) differs from the actual delivery by more than 15 min on ${staff} of ${withEta.length} orders. The customer-facing zone window and the per-order eta_at are two separate numbers.`, "lib/server/orders/transitions.ts: patch.etaAt = now + etaMinutes");
  } catch (e) {
    f.add("info", "orders", "ETA comparison skipped: database not readable from the audit", String(e).slice(0, 200));
  } finally {
    await pool?.end().catch(() => undefined);
  }
}
