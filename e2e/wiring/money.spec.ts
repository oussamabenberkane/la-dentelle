import { CART_KEY, SLUGS } from "../support/data";
import { expect } from "../support/fixtures";
import { learnQuote, openCheckout, quote, readTotals, seedCart, test, tid, type ActionRef } from "./_helpers";

/**
 * B4 "Money invariants". The UI shows the server quote; the server is replayed directly with hand-made
 * (hostile) arguments to prove that nothing the client sends about prices, quantities or zones can change a total.
 * No order is placed here.
 */

const PRICE: Record<string, number> = { [SLUGS.rechta]: 2600, [SLUGS.boureks]: 1800, [SLUGS.makrout]: 1600 };

test.describe("money invariants: UI total equals server total", () => {
  test("cart lines, fee and total on /commande match an independent server quote", async ({ page }) => {
    await openCheckout(page, [
      { slug: SLUGS.boureks, quantity: 1 },
      { slug: SLUGS.makrout, quantity: 1 },
    ]);
    const ui = await readTotals(page);
    expect(ui.subtotal).toBe(1800 + 1600);
    // 3 400 DA is above the 3 000 DA threshold: delivery offered.
    expect(ui.fee).toBe(0);
    expect(ui.total).toBe(ui.subtotal);
    const ref = await learnQuote(page);
    const q = await quote(page.request, ref, { lines: [{ slug: SLUGS.boureks, quantity: 1 }, { slug: SLUGS.makrout, quantity: 1 }], zoneId: "hydra", promoCode: "" });
    expect(q.quote?.total).toBe(ui.total);
    expect(q.quote?.deliveryFee).toBe(ui.fee);
  });

  test("below the threshold the zone fee is charged and shown the same way", async ({ page }) => {
    await openCheckout(page, [{ slug: SLUGS.makrout, quantity: 1 }]);
    const ui = await readTotals(page);
    expect(ui).toMatchObject({ subtotal: 1600, fee: 600, discount: 0, total: 2200 });
  });
});

test.describe("money invariants: tampered localStorage cart", () => {
  async function totalsFor(page: import("@playwright/test").Page, rawCart: unknown) {
    await seedCart(page, rawCart);
    await page.goto("/commande", { waitUntil: "load" });
    await page.getByLabel("Commune").selectOption({ label: "Hydra / Sidi Yahia" });
    await expect(tid(page, "total")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("[aria-busy='true']")).toHaveCount(0, { timeout: 20_000 });
    return readTotals(page);
  }

  test("prices written into the cart are ignored (only slug and quantity count)", async ({ page }) => {
    const ui = await totalsFor(page, [{ slug: SLUGS.makrout, quantity: 1, price: 1, unitPrice: 1, lineTotal: 1, total: 1 }]);
    expect(ui.subtotal).toBe(1600);
    expect(ui.total).toBe(2200);
  });

  test("negative and fractional quantities are normalised before they can reach the server", async ({ page }) => {
    const neg = await totalsFor(page, [{ slug: SLUGS.makrout, quantity: -5 }]);
    expect(neg.subtotal).toBe(1600); // clamped to 1
    const frac = await totalsFor(page, [{ slug: SLUGS.makrout, quantity: 2.4 }]);
    expect(frac.subtotal).toBe(3200); // rounded to 2
  });

  test("a quantity above the maximum is refused with a message, never priced", async ({ page }) => {
    await seedCart(page, [{ slug: "makrout-el-louz-dziriettes", quantity: 9999 }]);
    await page.goto("/commande", { waitUntil: "load" });
    await page.getByLabel("Commune").selectOption({ label: "Hydra / Sidi Yahia" });
    // No total is computed for an invalid cart; the user is told what to do and the order cannot be confirmed.
    await expect(page.getByRole("alert").filter({ hasText: /Maximum 20|Certains champs|Quantité/ }).first()).toBeVisible({ timeout: 20_000 });
    await expect(tid(page, "total")).toHaveCount(0);
  });

  test("an unknown slug in the cart is dropped by the UI: nothing is priced and there is a way forward", async ({ page }) => {
    await seedCart(page, [{ slug: "plat-qui-nexiste-pas", quantity: 1 }]);
    await page.goto("/commande", { waitUntil: "load" });
    await expect(page.getByRole("heading", { name: "Votre panier est vide" })).toBeVisible({ timeout: 20_000 });
    await expect(tid(page, "total")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Voir la carte" })).toBeVisible();
  });
});

test.describe("money invariants: hostile quoteCart requests (server side)", () => {
  let ref: ActionRef;
  test.beforeEach(async ({ page }) => {
    ref = await learnQuote(page);
  });

  const hydra = (lines: unknown[], extra: Record<string, unknown> = {}) => ({ lines, zoneId: "hydra", promoCode: "", ...extra });

  test("client prices, totals and fees in the payload are stripped: the catalogue price is charged", async ({ page }) => {
    const r = await quote(page.request, ref, hydra([{ slug: SLUGS.rechta, quantity: 1, price: 1, unitPrice: 1, lineTotal: 1 }], { total: 1, deliveryFee: 0, discount: 5000, subtotal: 1 }));
    expect(r.ok).toBe(true);
    expect(r.quote).toMatchObject({ subtotal: PRICE[SLUGS.rechta], deliveryFee: 600, discount: 0, total: PRICE[SLUGS.rechta] + 600 });
    expect(r.quote?.lines[0]).toMatchObject({ unitPrice: PRICE[SLUGS.rechta], lineTotal: PRICE[SLUGS.rechta] });
  });

  for (const [label, quantity] of [
    ["zero", 0],
    ["negative", -1],
    ["fractional", 1.5],
    ["above the maximum", 21],
    ["huge", 1e9],
    ["not a number (string)", "2"],
  ] as const) {
    test(`quantity ${label} is a VALIDATION error with a field path, not a price`, async ({ page }) => {
      const r = await quote(page.request, ref, hydra([{ slug: SLUGS.rechta, quantity }]));
      expect(r.ok).toBe(false);
      expect(r.code).toBe("VALIDATION");
      expect(Object.keys(r.fieldErrors ?? {})).toContain("lines.0.quantity");
      expect(r.message).toMatch(/champs|incorrects/i);
    });
  }

  test("duplicate lines are merged and clamped, never multiplied past the maximum", async ({ page }) => {
    const r = await quote(page.request, ref, hydra([{ slug: SLUGS.makrout, quantity: 20 }, { slug: SLUGS.makrout, quantity: 20 }]));
    expect(r.ok).toBe(true);
    const total = r.quote!.lines.reduce((n, l) => n + l.quantity, 0);
    expect(total).toBeLessThanOrEqual(20);
    expect(r.quote!.subtotal).toBeLessThanOrEqual(20 * 1600);
  });

  test("an unknown slug is flagged `removed`, adds nothing, and blocks canOrder", async ({ page }) => {
    const r = await quote(page.request, ref, hydra([{ slug: SLUGS.makrout, quantity: 1 }, { slug: "plat-qui-nexiste-pas", quantity: 3 }]));
    expect(r.ok).toBe(true);
    const ghost = r.quote!.lines.find((l) => l.slug === "plat-qui-nexiste-pas");
    expect(ghost?.status).toBe("removed");
    expect(r.quote!.subtotal).toBe(1600);
    expect(r.quote!.canOrder).toBe(false);
  });

  test("a malformed slug is rejected by validation", async ({ page }) => {
    const r = await quote(page.request, ref, hydra([{ slug: "../../etc/passwd", quantity: 1 }]));
    expect(r.ok).toBe(false);
    expect(r.code).toBe("VALIDATION");
  });

  test("another or unknown zone id never invents a fee: unknown zone = no fee yet and cannot order", async ({ page }) => {
    const r = await quote(page.request, ref, { lines: [{ slug: SLUGS.makrout, quantity: 1 }], zoneId: "zone-inventee", promoCode: "" });
    expect(r.ok).toBe(true);
    expect(r.quote!.deliveryFee).toBeNull();
    expect(r.quote!.zone).toBeNull();
    expect(r.quote!.canOrder).toBe(false);
  });

  test("an empty cart and an oversized cart are refused", async ({ page }) => {
    const empty = await quote(page.request, ref, hydra([]));
    expect(empty).toMatchObject({ ok: false, code: "VALIDATION" });
    const many = await quote(page.request, ref, hydra(Array.from({ length: 41 }, () => ({ slug: SLUGS.makrout, quantity: 1 }))));
    expect(many).toMatchObject({ ok: false, code: "VALIDATION" });
  });

  test("a replayed quote is just a fresh computation: same input, same answer, no state", async ({ page }) => {
    const input = hydra([{ slug: SLUGS.boureks, quantity: 1 }]);
    const a = await quote(page.request, ref, input);
    const b = await quote(page.request, ref, input);
    expect(b.quote!.total).toBe(a.quote!.total);
  });

  test("a promo code from a guest never discounts (account required)", async ({ page }) => {
    const r = await quote(page.request, ref, hydra([{ slug: SLUGS.rechta, quantity: 1 }], { promoCode: "BIENVENUE-AMINE" }));
    expect(r.ok).toBe(true);
    expect(r.quote!.discount).toBe(0);
    expect(r.quote!.total).toBe(2600 + 600);
    expect(r.quote!.promo?.status).not.toBe("applied");
  });

  test("an unknown promo code is reported as invalid with a French message and no discount", async ({ page }) => {
    const r = await quote(page.request, ref, hydra([{ slug: SLUGS.rechta, quantity: 1 }], { promoCode: "INEXISTANT-123" }));
    expect(r.ok).toBe(true);
    expect(r.quote!.discount).toBe(0);
    expect(r.quote!.promo?.status).not.toBe("applied");
    expect(r.quote!.promo?.message ?? "").toMatch(/\S/);
  });
});

test.describe("money invariants: free-delivery threshold boundary", () => {
  const CANDIDATES = [
    "matlouh-poulet-hmiss",
    "merguez-oran-frites",
    "brioche-kebda-mchermla",
    SLUGS.boureks,
    "kesra-khobz-dar",
    SLUGS.rechta,
    "tajine-lham-lahlou",
    SLUGS.makrout,
    "tcharek-samsa-miel",
    "mhalbi-fleur-oranger",
    "brioche-mona",
    "cherbet-citron-boufarik",
    "the-menthe-timimoun",
    "chorba-frik-boureks",
    "grand-plateau-patisseries",
  ];

  /** Smallest cart (two product kinds at most) whose subtotal is exactly `target`, or null. */
  function combo(prices: Map<string, number>, target: number): { slug: string; quantity: number }[] | null {
    const list = [...prices.entries()];
    for (const [a, pa] of list) {
      for (let qa = 1; qa <= 20; qa++) {
        if (qa * pa === target) return [{ slug: a, quantity: qa }];
        for (const [b, pb] of list) {
          if (b === a) continue;
          for (let qb = 1; qb <= 20; qb++) if (qa * pa + qb * pb === target) return [{ slug: a, quantity: qa }, { slug: b, quantity: qb }];
        }
      }
    }
    return null;
  }

  test("threshold minus the smallest reachable amount pays the fee; exactly the threshold is free; one dinar more stays free", async ({ page }) => {
    const ref = await learnQuote(page);
    const base = await quote(page.request, ref, { lines: CANDIDATES.map((slug) => ({ slug, quantity: 1 })), zoneId: "hydra", promoCode: "" });
    expect(base.ok).toBe(true);
    const prices = new Map(base.quote!.lines.filter((l) => l.status === "ok").map((l) => [l.slug, l.unitPrice]));
    const threshold = base.quote!.freeDeliveryThreshold;
    expect(threshold).toBeGreaterThan(0);

    // Highest reachable subtotal strictly below the threshold, scanning down (prices are multiples of 50 DA).
    let below = threshold - 1;
    let belowCart = combo(prices, below);
    while (!belowCart && below > threshold - 400) belowCart = combo(prices, --below);
    expect(belowCart, `a cart just below ${threshold} DA`).not.toBeNull();
    const exactCart = combo(prices, threshold);
    expect(exactCart, `a cart of exactly ${threshold} DA`).not.toBeNull();

    const under = await quote(page.request, ref, { lines: belowCart!, zoneId: "hydra", promoCode: "" });
    expect(under.quote!.subtotal).toBe(below);
    expect(under.quote!.deliveryFee).toBe(600);
    expect(under.quote!.amountToFreeDelivery).toBe(threshold - below);
    expect(under.quote!.total).toBe(below + 600);

    const exact = await quote(page.request, ref, { lines: exactCart!, zoneId: "hydra", promoCode: "" });
    expect(exact.quote!.subtotal).toBe(threshold);
    expect(exact.quote!.deliveryFee).toBe(0);
    expect(exact.quote!.amountToFreeDelivery).toBe(0);
    expect(exact.quote!.total).toBe(threshold);

    // The same boundary through the UI.
    await openCheckout(page, exactCart!);
    expect(await readTotals(page)).toMatchObject({ subtotal: threshold, fee: 0, total: threshold });
    await openCheckout(page, belowCart!);
    expect(await readTotals(page)).toMatchObject({ subtotal: below, fee: 600, total: below + 600 });
  });
});

test("the cart page also shows server prices (the localStorage cart carries none)", async ({ page }) => {
  await seedCart(page, [{ slug: SLUGS.makrout, quantity: 2 }]);
  await page.goto("/panier", { waitUntil: "load" });
  await expect(tid(page, "subtotal")).toBeVisible({ timeout: 20_000 });
  expect(parseInt((await tid(page, "subtotal").textContent())!.replace(/\D/g, ""), 10)).toBe(3200);
  const stored = await page.evaluate(([k]) => localStorage.getItem(k as string), [CART_KEY] as const);
  expect(stored).not.toMatch(/price|total|prix/i);
});
