import { test, expect } from "../support/fixtures";
import { scrollThrough, settle, dropKnownTodo19 } from "./_helpers";

test.afterEach(({ issues }) => dropKnownTodo19(issues));

test.describe("design rules", () => {
  test("one font family and token colours only", async ({ page }) => {
    const problems: string[] = [];
    for (const route of ["/", "/menu", "/menu/rechta-imperiale", "/panier", "/commande", "/connexion"]) {
      await page.goto(route, { waitUntil: "load" });
      await settle(page);
      const r = await page.evaluate(() => {
        // Allowed colours: every --color-* token resolved to rgb, plus white, black and transparent.
        const probe = document.createElement("span");
        document.body.appendChild(probe);
        const allowed = new Set<string>(["0,0,0", "255,255,255"]);
        const rgbOf = (c: string) => (c.match(/rgba?\(([^)]+)\)/)?.[1] ?? "").split(/[ ,/]+/).slice(0, 3).join(",");
        const names = new Set<string>();
        const visit = (rules: CSSRuleList) => {
          for (const rule of Array.from(rules)) {
            if (rule instanceof CSSStyleRule) {
              for (const n of Array.from(rule.style)) if (n.startsWith("--color-")) names.add(n);
            } else if ("cssRules" in rule) visit((rule as CSSGroupingRule).cssRules);
          }
        };
        for (const sheet of Array.from(document.styleSheets)) {
          try {
            visit(sheet.cssRules);
          } catch {
            continue;
          }
        }
        for (const n of names) {
          probe.style.color = `var(${n})`;
          allowed.add(rgbOf(getComputedStyle(probe).color));
        }
        probe.remove();
        const fonts = new Map<string, number>();
        const badColours = new Map<string, string>();
        for (const el of Array.from(document.body.querySelectorAll<HTMLElement>("*"))) {
          if (!el.getBoundingClientRect().width) continue;
          const cs = getComputedStyle(el);
          if (Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent?.trim())) {
            const fam = cs.fontFamily.split(",")[0].replace(/["']/g, "").trim();
            fonts.set(fam, (fonts.get(fam) ?? 0) + 1);
          }
          for (const prop of ["color", "backgroundColor", "borderTopColor"] as const) {
            const v = cs[prop];
            if (!v || v === "rgba(0, 0, 0, 0)" || (prop === "borderTopColor" && cs.borderTopWidth === "0px")) continue;
            if (/^(oklab|oklch|color)\(/.test(v)) continue; // token with an opacity modifier (color-mix)
            const rgb = rgbOf(v);
            if (!allowed.has(rgb) && badColours.size < 6) badColours.set(`${prop} ${v}`, `<${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 50)}">`);
          }
        }
        return { fonts: Array.from(fonts.keys()), bad: Array.from(badColours.entries()) };
      });
      const fonts = r.fonts.filter((f) => !/Material Symbols|^symbols$/i.test(f));
      if (fonts.length > 1) problems.push(`${route}: several font families ${fonts.join(" | ")}`);
      for (const [c, where] of r.bad) problems.push(`${route}: off-token colour ${c} on ${where}`);
    }
    expect(problems, problems.join("\n")).toEqual([]);
  });

  test("tap targets are at least 32 px on phones", async ({ page }, testInfo) => {
    test.skip(!/mobile/.test(testInfo.project.name), "phone projects only");
    const small: string[] = [];
    for (const route of ["/", "/menu", "/menu/rechta-imperiale", "/panier", "/favoris", "/connexion"]) {
      await page.goto(route, { waitUntil: "load" });
      await settle(page);
      await scrollThrough(page);
      const s = await page.evaluate(() => {
        const out: string[] = [];
        for (const el of Array.from(document.querySelectorAll<HTMLElement>("a[href],button,input:not([type=hidden]),select,[role=button]"))) {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height || getComputedStyle(el).visibility === "hidden") continue;
          if (el.closest("[aria-hidden='true']") || el.matches(".sr-only")) continue;
          // WCAG 2.5.8 exception: an inline link inside a sentence (its parent holds other text) is sized by the text line.
          if (el.tagName === "A" && getComputedStyle(el).display === "inline" && (el.parentElement?.textContent ?? "").trim().length > (el.textContent ?? "").trim().length + 8) continue;
          if (r.width < 32 || r.height < 32) out.push(`${(el.getAttribute("aria-label") ?? el.textContent ?? el.tagName).trim().slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)}`);
        }
        return out;
      });
      for (const x of s.slice(0, 6)) small.push(`${route}: ${x}`);
    }
    expect(small, small.join("\n")).toEqual([]);
  });

  test("primary add button is at least 44 px high on phones", async ({ page }, testInfo) => {
    test.skip(!/mobile/.test(testInfo.project.name), "phone projects only");
    await page.goto("/menu/rechta-imperiale", { waitUntil: "load" });
    await settle(page);
    const btn = page.getByRole("button", { name: /Ajouter au panier/ }).last();
    await expect(btn).toBeVisible();
    const box = await btn.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  });

  test("unknown route renders the French 404 with a way forward", async ({ page, issues }) => {
    issues.ignoreHttp(/page-qui-nexiste/);
    const res = await page.goto("/page-qui-nexiste-pas", { waitUntil: "load" });
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("link").filter({ hasText: /carte|accueil|retour/i }).first()).toBeVisible();
    issues.console.length = 0; // the browser logs every 404 document; the status is asserted above
  });

  test("unknown product slug answers 404", async ({ page, issues }) => {
    // `next dev` answers 404. A production build streams HTTP 200: Cache Components commits the status before the page decides
    // `notFound()` (the body is still the French 404). Known framework limit, so on a production server this is an expected failure.
    test.fail(process.env.E2E_DEV !== "1", "production build streams HTTP 200 for an unknown product (Cache Components commits the status early)");
    issues.ignoreHttp(/plat-inexistant/);
    const res = await page.goto("/menu/plat-inexistant-xyz", { waitUntil: "load" });
    issues.console.length = 0; // the browser logs the 404 document itself
    expect(res?.status()).toBe(404);
  });
});
