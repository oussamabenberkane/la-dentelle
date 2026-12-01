import { test, expect } from "../support/fixtures";
import { ROUTES, VIEWPORTS, scrollThrough, settle, dropKnownTodo19 } from "./_helpers";

const CLS_ROUTES = ["/", "/menu", "/menu/rechta-imperiale"];

// The viewport sweep sets its own sizes, so it runs once (desktop project) instead of four times.
test.afterEach(({ issues }) => dropKnownTodo19(issues));

test.describe("layout across viewports", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "sweeps its own viewports");
  });

  for (const route of ROUTES) {
    test(`${route}: no horizontal overflow, nothing off-screen, images loaded`, async ({ page }) => {
      test.setTimeout(120_000);
      // TODO.md #29: at 320 px the sticky add-to-cart bar on a product page reaches the right edge.
      test.fail(route === "/menu/rechta-imperiale", "TODO #29: sticky add-to-cart bar overflows at 320 px");
      const problems: string[] = [];
      for (const width of VIEWPORTS) {
        await page.setViewportSize({ width, height: width < 768 ? 800 : 900 });
        await page.goto(route, { waitUntil: "load" });
        await settle(page);
        await scrollThrough(page);
        const report = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          const out: string[] = [];
          if (document.documentElement.scrollWidth > vw + 1) out.push(`scrollWidth ${document.documentElement.scrollWidth} > ${vw}`);
          // Visible elements that stick out of the viewport and are not inside a scroll container / clipped ancestor.
          for (const el of Array.from(document.body.querySelectorAll<HTMLElement>("*"))) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            if (r.right <= vw + 1 && r.left >= -1) continue;
            const cs = getComputedStyle(el);
            if (cs.visibility === "hidden" || cs.display === "none" || cs.position === "fixed") continue;
            let clipped = false;
            for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
              const o = getComputedStyle(p);
              if (/(hidden|auto|scroll|clip)/.test(o.overflowX) && p.getBoundingClientRect().right <= vw + 1) {
                clipped = true;
                break;
              }
            }
            if (!clipped && !el.closest("[aria-hidden='true']") && out.length < 5) out.push(`<${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 60)}"> spans ${Math.round(r.left)}..${Math.round(r.right)} (viewport ${vw})`);
          }
          // Text truncated by a fixed box (clipped text) on elements that are not meant to ellipsize.
          for (const el of Array.from(document.body.querySelectorAll<HTMLElement>("h1,h2,h3,button,a,label,p,span"))) {
            const cs = getComputedStyle(el);
            if (cs.textOverflow === "ellipsis" || cs.webkitLineClamp !== "none" || cs.overflowX === "auto" || cs.overflowX === "scroll") continue;
            if (/(hidden|clip)/.test(cs.overflowX) && el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 2 && el.children.length === 0 && el.textContent?.trim() && out.length < 8) {
              out.push(`clipped text "${el.textContent.trim().slice(0, 40)}" (${el.scrollWidth} > ${el.clientWidth})`);
            }
          }
          const bad = Array.from(document.images)
            .filter((i) => i.getBoundingClientRect().width > 0 && getComputedStyle(i).visibility !== "hidden")
            .filter((i) => !(i.complete && i.naturalWidth > 0))
            .map((i) => i.currentSrc || i.src);
          if (bad.length) out.push(`images not loaded: ${bad.slice(0, 3).join(", ")}`);
          return out;
        });
        for (const r of report) problems.push(`${width}px: ${r}`);
      }
      expect(problems, problems.join("\n")).toEqual([]);
    });
  }

  for (const route of CLS_ROUTES) {
  test(`layout shift after hydration stays under 0.1: ${route}`, async ({ page }) => {
    test.fixme(route === "/menu/rechta-imperiale", "Quarantined, intermittent: product page CLS was 0.208 (limit 0.1) on some loads and passed on others (depends on whether the image is cached); tracked in TODO.md");
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number };
      w.__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(route, { waitUntil: "load" });
    await settle(page);
    await page.waitForTimeout(1_000);
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    expect(cls, `CLS ${cls.toFixed(3)} on ${route}`).toBeLessThan(0.1);
  });
  }
});
