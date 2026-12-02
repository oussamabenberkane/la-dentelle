import fs from "node:fs";
import path from "node:path";
import { expect } from "../support/fixtures";
import { test } from "./_helpers";

/**
 * B4 "Contract map": every Server Action and Route Handler of the app is reachable from a UI control (or documented
 * as not UI-driven), and is covered by a named spec. A NEW action or route fails this test until it is listed here,
 * so no endpoint ships unreachable or untested without someone deciding it.
 *
 * Pure static check (reads the sources), so it runs in every project in milliseconds.
 */

const ROOT = path.resolve(__dirname, "..", "..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");

function walk(dir: string, match: RegExp, out: string[] = []): string[] {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) {
      if (e.name === "node_modules" || e.name === ".next" || e.name === ".output") continue;
      walk(rel, match, out);
    } else if (match.test(e.name)) out.push(rel);
  }
  return out;
}

/** `evidence`: [spec file, text that must appear in it]. `gap`: honest reason this suite does not cover it. */
type Entry = { evidence: [string, string] } | { gap: string };

const FLOWS = "covered by the account/back-office flows of E2E_FLOWS if at all; not exercised by E2E_WIRING";

const ACTIONS: Record<string, Entry> = {
  // app/actions/orders.ts
  quoteCart: { evidence: ["money.spec.ts", "learnQuote"] },
  placeOrder: { evidence: ["lifecycle.spec.ts", "placeGuest("] },
  claimGuestOrder: { evidence: ["lifecycle.spec.ts", "a guest link is dead once an account claims the order"] },
  // app/actions/account.ts
  signUpCustomer: { evidence: ["lifecycle.spec.ts", "signUpFresh"] },
  deleteMyAccount: { evidence: ["lifecycle.spec.ts", "Supprimer définitivement"] },
  updateProfile: { gap: FLOWS },
  saveAddress: { gap: FLOWS },
  deleteAddress: { gap: FLOWS },
  setDefaultAddress: { gap: FLOWS },
  toggleFavorite: { gap: FLOWS },
  mergeGuestFavorites: { gap: FLOWS },
  // app/actions/admin/orders.ts
  acceptOrder: { evidence: ["lifecycle.spec.ts", "async function accept("] },
  refuseOrder: { evidence: ["lifecycle.spec.ts", '"Refuser la commande"'] },
  advanceOrder: { evidence: ["lifecycle.spec.ts", "Lancer la préparation"] },
  cancelOrder: { evidence: ["lifecycle.spec.ts", '"Annuler la commande"'] },
  pickUpOrder: { evidence: ["lifecycle.spec.ts", "Récupérée"] },
  deliverOrder: { evidence: ["lifecycle.spec.ts", "Livrée : saisir le code"] },
  assignCourier: { evidence: ["lifecycle.spec.ts", "Assigner un livreur"] },
  // app/actions/admin/settings.ts, catalogue.ts
  setOrderingPaused: { evidence: ["lifecycle.spec.ts", "Mettre en pause"] },
  setProductAvailability: { evidence: ["lifecycle.spec.ts", "the-menthe-timimoun"] },
  saveRestaurantInfo: { gap: "back-office settings forms: no spec yet (admin CRUD is outside B4 and E2E_FLOWS' storefront scope)" },
  saveOpeningHours: { evidence: ["backoffice-crud.spec.ts", "opening hours: a schedule saved from the back office"] },
  addClosure: { gap: "back-office form not driven" },
  removeClosure: { gap: "back-office form not driven" },
  saveDeliverySettings: { evidence: ["backoffice-crud.spec.ts", "free-delivery threshold: set through the form"] },
  upsertProduct: { evidence: ["backoffice-crud.spec.ts", "create through the form: the dish is in the database"] },
  archiveProduct: { evidence: ["backoffice-crud.spec.ts", "archive through the UI"] },
  restoreProduct: { evidence: ["backoffice-crud.spec.ts", "restoreRef"] },
  reorderProducts: { gap: "back-office catalogue editor not driven" },
  upsertCategory: { gap: "back-office categories not driven" },
  deleteCategory: { gap: "back-office categories not driven" },
  reorderCategories: { gap: "back-office categories not driven" },
  upsertLabel: { gap: "back-office labels not driven" },
  deleteLabel: { gap: "back-office labels not driven" },
  saveHeroSlides: { evidence: ["backoffice-crud.spec.ts", "editing the first hero slide"] },
  saveRibbon: { gap: "back-office content not driven" },
  saveHomeSections: { gap: "back-office content not driven" },
  upsertPromo: { evidence: ["promo-showcase.spec.ts", "Créer et mettre en avant"] },
  setPromoShowcase: { evidence: ["promo-showcase.spec.ts", "Remettre en avant"] },
  setPromoActive: { gap: "promo admin not driven" },
  saveWelcomePromoConfig: { gap: "promo admin not driven" },
  inviteStaff: { gap: "staff admin not driven" },
  updateStaffRole: { gap: "staff admin not driven" },
  setStaffActive: { gap: "staff admin not driven" },
  upsertZone: { evidence: ["backoffice-crud.spec.ts", "create a commune through the form"] },
  deleteZone: { gap: "zone admin not driven" },
  reorderZones: { gap: "zone admin not driven" },
};

const ROUTES: Record<string, Entry> = {
  "app/api/account/export/route.ts": { evidence: ["lifecycle.spec.ts", "/api/account/export"] },
  "app/api/admin/feed/route.ts": { evidence: ["auth-matrix.spec.ts", "/api/admin/feed"] },
  "app/api/admin/exports/[kind]/route.ts": { evidence: ["auth-matrix.spec.ts", "/api/admin/exports/"] },
  "app/api/admin/uploads/route.ts": { evidence: ["b4-gaps.spec.ts", "/api/admin/uploads"] },
  "app/api/test/revalidate/route.ts": { evidence: ["backoffice-crud.spec.ts", "bustCaches"] },
  "app/api/auth/[...all]/route.ts": { evidence: ["auth-matrix.spec.ts", "/api/auth/sign-up/email"] },
  "app/api/courier/position/route.ts": { evidence: ["lifecycle.spec.ts", "postCourierPosition"] },
  "app/api/cron/purge-positions/route.ts": { evidence: ["auth-matrix.spec.ts", "/api/cron/purge-positions"] },
  "app/api/orders/[id]/tracking/route.ts": { evidence: ["lifecycle.spec.ts", "trackingOf"] },
};

const specText = (name: string) => read(`e2e/wiring/${name}`);

test.describe("contract map", () => {
  const actionFiles = [...walk("app/actions", /\.ts$/)];
  const exported = actionFiles.flatMap((f) => [...read(f).matchAll(/^export async function (\w+)/gm)].map((m) => ({ name: m[1], file: f })));
  const ui = [...walk("components", /\.tsx?$/), ...walk("app", /\.tsx$/), ...walk("lib/store", /\.tsx?$/)];
  const uiSources = ui.map((f) => ({ f, text: read(f) }));

  test("every Server Action is listed in the map (a new one must be classified)", () => {
    const names = new Set(exported.map((e) => e.name));
    expect(names.size).toBeGreaterThan(30);
    const unlisted = [...names].filter((n) => !(n in ACTIONS));
    expect(unlisted, `new Server Actions not in the contract map: ${unlisted.join(", ")}`).toEqual([]);
    const stale = Object.keys(ACTIONS).filter((n) => !names.has(n));
    expect(stale, `map entries without an action: ${stale.join(", ")}`).toEqual([]);
  });

  test("every Server Action is imported by a UI component (no unreachable action)", () => {
    const unreachable = exported.filter(({ name }) => {
      const importRe = new RegExp(String.raw`import\s*\{[^}]*\b${name}\b[^}]*\}\s*from\s*"@/app/actions`);
      return !uiSources.some((s) => importRe.test(s.text));
    });
    expect(unreachable.map((u) => `${u.name} (${u.file})`), "actions no component imports").toEqual([]);
  });

  test("every action that claims coverage is really named in its spec; gaps are listed as annotations", () => {
    const missing: string[] = [];
    for (const [name, entry] of Object.entries(ACTIONS)) {
      if ("gap" in entry) {
        test.info().annotations.push({ type: "gap", description: `${name}: ${entry.gap}` });
        continue;
      }
      const [spec, marker] = entry.evidence;
      if (!specText(spec).includes(marker)) missing.push(`${name}: "${marker}" not found in ${spec}`);
    }
    expect(missing).toEqual([]);
  });

  test("every Route Handler is listed and covered", () => {
    const routes = walk("app/api", /^route\.ts$/);
    const unlisted = routes.filter((r) => !(r in ROUTES));
    expect(unlisted, `new route handlers not in the contract map: ${unlisted.join(", ")}`).toEqual([]);
    const missing: string[] = [];
    for (const [route, entry] of Object.entries(ROUTES)) {
      expect(routes, `route listed but gone: ${route}`).toContain(route);
      if ("gap" in entry) continue;
      const [spec, marker] = entry.evidence;
      if (!specText(spec).includes(marker)) missing.push(`${route}: "${marker}" not found in ${spec}`);
    }
    expect(missing).toEqual([]);
  });

  test("the storefront calls quoteCart, placeOrder and claimGuestOrder from the screens that promise them", () => {
    const callers = (fn: string) => uiSources.filter((s) => new RegExp(String.raw`\b${fn}\(`).test(s.text)).map((s) => s.f);
    expect(callers("placeOrder")).toContain("components/checkout/CheckoutView.tsx");
    expect(callers("claimGuestOrder")).toContain("components/tracking/TrackingView.tsx");
    expect(callers("quoteCart").length).toBeGreaterThan(0);
    // The export link and the polling route are wired to their screens.
    expect(read("components/account/AccountPanels.tsx")).toContain("/api/account/export");
    expect(uiSources.some((s) => s.text.includes("/tracking"))).toBe(true);
    expect(uiSources.some((s) => s.text.includes("/api/admin/feed"))).toBe(true);
    expect(uiSources.some((s) => s.text.includes("/api/courier/position"))).toBe(true);
  });
});
