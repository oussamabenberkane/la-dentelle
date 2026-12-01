import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { settle, dropKnownTodo19, signedInContext } from "./_helpers";

/** Opens each kind of sheet and returns the trigger locator factory. */
const SHEETS: { name: string; path: string; trigger: (p: Page) => ReturnType<Page["getByRole"]>; phoneOnly?: boolean; tabletOnly?: boolean }[] = [
  { name: "filter and sort sheet", path: "/menu", trigger: (p) => p.getByRole("button", { name: "Filtres et tri" }).first() },
  { name: "navigation sheet (tablet header)", path: "/", trigger: (p) => p.getByRole("button", { name: "Ouvrir le menu" }), tabletOnly: true },
];

const tabbable = (p: Page) =>
  p.evaluate(() => {
    const d = document.querySelector<HTMLElement>("[role=dialog]");
    return { inside: !!d && d.contains(document.activeElement), tag: document.activeElement?.tagName ?? "" };
  });

test.afterEach(({ issues }) => dropKnownTodo19(issues));

test.describe("sheets: focus trap, Escape, focus return, no keyboard pop", () => {
  for (const s of SHEETS) {
    test(s.name, async ({ page }, testInfo) => {
      const project = testInfo.project.name;
      test.skip(!!s.tabletOnly && project !== "tablet", "only the tablet header has this sheet");
      test.skip(!s.tabletOnly && !/mobile/.test(project), "the filter button is in the phone layout");
      await page.goto(s.path, { waitUntil: "load" });
      await settle(page);
      const trigger = s.trigger(page);
      await expect(trigger).toBeVisible();
      await trigger.focus();
      await trigger.click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await page.waitForTimeout(400);

      // On touch screens focus must not land on a text field (that would pop the keyboard).
      const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
      if (coarse) {
        const onField = await page.evaluate(() => {
          const a = document.activeElement as HTMLElement | null;
          return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !["checkbox", "radio", "button"].includes((a as HTMLInputElement).type);
        });
        expect(onField, "a text field is focused on open on a touch device").toBe(false);
      }

      // Tab and Shift+Tab stay inside.
      for (let i = 0; i < 25; i++) {
        await page.keyboard.press("Tab");
        expect((await tabbable(page)).inside, `Tab #${i + 1} left the dialog`).toBe(true);
      }
      for (let i = 0; i < 25; i++) {
        await page.keyboard.press("Shift+Tab");
        expect((await tabbable(page)).inside, `Shift+Tab #${i + 1} left the dialog`).toBe(true);
      }

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      // Focus returns to the trigger.
      await expect(trigger).toBeFocused();
    });
  }

  test("account sheets (addresses) trap focus and return focus", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "account list with sheets is the phone layout; one phone size is enough");
    const ctx = await signedInContext(browser);
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto("/compte", { waitUntil: "load" });
    await settle(page);
    const trigger = page.getByRole("button", { name: /adresses/i }).first();
    await expect(trigger).toBeVisible({ timeout: 20_000 });
    await trigger.focus();
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.waitForTimeout(400);
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press("Tab");
      expect((await tabbable(page)).inside, `Tab #${i + 1} left the dialog`).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await ctx.close();
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("sheet opens without a positional animation", async ({ page }, testInfo) => {
    test.skip(!/mobile/.test(testInfo.project.name), "the filter button exists only in the phone layout");
    await page.goto("/menu", { waitUntil: "load" });
    await settle(page);
    await page.evaluate(() => {
      const w = window as unknown as { __moves: string[] };
      w.__moves = [];
      const tick = () => {
        const d = document.querySelector<HTMLElement>("[role=dialog]");
        if (d) {
          const t = getComputedStyle(d).transform;
          if (t && t !== "none" && t !== "matrix(1, 0, 0, 1, 0, 0)") w.__moves.push(t);
        }
        requestAnimationFrame(tick);
      };
      tick();
    });
    await page.getByRole("button", { name: "Filtres et tri" }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.waitForTimeout(800);
    const moves = await page.evaluate(() => (window as unknown as { __moves: string[] }).__moves);
    // The first frame may sit at the initial offset; an animation produces several distinct transforms.
    expect(new Set(moves).size, `the sheet slid or scaled while reduced motion is on: ${moves.slice(0, 3).join(" ; ")}`).toBeLessThanOrEqual(1);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("page transition drops the slide but the page still works", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });
    await settle(page);
    // Record every animation that runs on the document (including view-transition pseudo elements) during navigation.
    await page.evaluate(() => {
      const w = window as unknown as { __anims: string[] };
      w.__anims = [];
      const sample = () => {
        for (const a of document.documentElement.getAnimations({ subtree: true } as GetAnimationsOptions)) {
          const eff = a.effect as KeyframeEffect | null;
          const kfs = eff?.getKeyframes?.() ?? [];
          const moving = kfs.some((k) => ["transform", "translate", "scale"].some((p) => p in k && k[p] !== "none" && k[p] !== undefined));
          const dur = Number(eff?.getComputedTiming().duration ?? 0);
          if (moving && dur > 50) w.__anims.push(`${eff?.pseudoElement ?? "el"} ${dur}ms`);
        }
        requestAnimationFrame(sample);
      };
      sample();
    });
    const link = page.getByRole("link", { name: /^(La carte|Carte|Menu)/i }).first();
    if (await link.isVisible().catch(() => false)) await link.click();
    else await page.goto("/menu");
    await page.waitForURL(/\/menu/);
    await page.waitForTimeout(800);
    const anims = await page.evaluate(() => (window as unknown as { __anims: string[] }).__anims);
    expect(anims.slice(0, 3), "positional animations ran with reduced motion").toEqual([]);
    await expect(page.locator("main")).toBeVisible();
    await expect(page.getByRole("button", { name: /Ajouter .* au panier/ }).first()).toBeVisible();
  });

  test("CSS animation and transition durations collapse", async ({ page }) => {
    await page.goto("/menu", { waitUntil: "load" });
    await settle(page);
    const long = await page.evaluate(() => {
      const out: string[] = [];
      for (const el of Array.from(document.body.querySelectorAll<HTMLElement>("*"))) {
        const cs = getComputedStyle(el);
        const dur = (s: string) => Math.max(...s.split(",").map((x) => parseFloat(x) * (x.includes("ms") ? 1 : 1000)));
        if (dur(cs.animationDuration) > 50 || dur(cs.transitionDuration) > 50) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 30)} ${cs.animationDuration}/${cs.transitionDuration}`);
      }
      return out.slice(0, 5);
    });
    expect(long, long.join("\n")).toEqual([]);
  });
});

test.describe("visible keyboard focus", () => {
  async function tabThrough(page: Page, count: number): Promise<string[]> {
    const invisible: string[] = [];
    for (let i = 0; i < count; i++) {
      await page.keyboard.press("Tab");
      const r = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const cs = getComputedStyle(el);
        const outline = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
        const ring = cs.boxShadow !== "none";
        // A focus-visible style that differs from the unfocused one is enough; check outline or shadow on the element or its wrapper.
        const wrap = el.closest("label,[class*=field]") as HTMLElement | null;
        const wcs = wrap ? getComputedStyle(wrap) : null;
        const wrapRing = !!wcs && (wcs.boxShadow !== "none" || (wcs.outlineStyle !== "none" && parseFloat(wcs.outlineWidth) > 0));
        const hidden = el.getBoundingClientRect().width === 0;
        return { ok: outline || ring || wrapRing || hidden, name: (el.getAttribute("aria-label") ?? el.textContent ?? el.tagName).trim().slice(0, 30) };
      });
      if (r && !r.ok) invisible.push(r.name);
    }
    return invisible;
  }

  test("header and home show a focus indicator", async ({ page }, testInfo) => {
    test.skip(/mobile/.test(testInfo.project.name), "keyboard focus is a desktop concern");
    await page.goto("/", { waitUntil: "load" });
    await settle(page);
    const bad = await tabThrough(page, 12);
    expect(bad, `no visible focus on: ${bad.join(", ")}`).toEqual([]);
  });

  test("checkout fields show a focus indicator", async ({ page }, testInfo) => {
    test.skip(/mobile/.test(testInfo.project.name), "keyboard focus is a desktop concern");
    await page.goto("/menu", { waitUntil: "load" });
    await page.evaluate(() => localStorage.setItem("ladentelle:v2", JSON.stringify({ version: 2, cart: [{ slug: "rechta-imperiale", quantity: 1 }], favorites: [] })));
    await page.goto("/commande", { waitUntil: "load" });
    await settle(page);
    await page.getByLabel(/Nom et Prénom/).focus();
    const bad = await tabThrough(page, 8);
    expect(bad, `no visible focus on: ${bad.join(", ")}`).toEqual([]);
  });
});
