import { chromium } from "@playwright/test";

const site = process.env.SITE ?? "https://la-dentelle-6dhb.vercel.app";
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const hide = (s) => s.replace(/key=[A-Za-z0-9]+/g, "key=***");
page.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log("console", m.type(), hide(m.text()).slice(0, 300)));
page.on("pageerror", (e) => console.log("pageerror", hide(e.message).slice(0, 300)));
page.on("worker", (w) => console.log("worker", hide(w.url()).slice(0, 150)));
page.on("response", (r) => (/maptiler|worker|maplibre/.test(r.url()) || r.status() >= 400) && console.log(r.status(), hide(r.url()).slice(0, 150)));
page.on("requestfailed", (r) => console.log("failed", hide(r.url()).slice(0, 150), r.failure()?.errorText));

await page.goto(`${site}/menu`, { waitUntil: "load" });
await page.locator('button[aria-label^="Ajouter"]:visible').first().click();
await page.waitForTimeout(3000);
await page.goto(`${site}/commande`, { waitUntil: "load" });
await page.waitForTimeout(8000);
const group = page.getByRole("group", { name: "Point de livraison" });
await group.scrollIntoViewIfNeeded();
await page.waitForTimeout(2000);
console.log("canvas count", await page.locator("canvas.maplibregl-canvas").count());
console.log(await page.evaluate(() => [...document.querySelectorAll(".maplibregl-map")].map((e) => ({ position: getComputedStyle(e).position, width: e.clientWidth, height: e.clientHeight, parentHeight: e.parentElement.clientHeight }))));
await group.screenshot({ path: process.argv[2] });
await browser.close();
