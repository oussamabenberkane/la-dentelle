// Dev helper: node scripts/shot.mjs <path> <out.png> [desktop|tablet|mobile] [fullPage=1] [setupJs]
//   Env: BASE (default http://localhost:3000)
//        LOGIN="email:password"  signs in first through Better Auth (demo customer: amine.benali@example.dz:dentelle2025)
//        W=<px>                  custom viewport width (e.g. 320) instead of the mode preset
//   setupJs runs in the page before navigating (e.g. seeding the v2 cart:
//   localStorage.setItem("ladentelle:v2", JSON.stringify({version:2,cart:[{slug:"rechta-imperiale",quantity:2}],favorites:[]})) ).
import { chromium, devices } from "@playwright/test";
const [, , path = "/", out = "shot.png", mode = "desktop", full = "1", setup] = process.argv;
const browser = await chromium.launch();
const viewport = process.env.W ? { width: Number(process.env.W), height: 800 } : null;
const ctx = await browser.newContext(
  viewport ? { viewport } : mode === "mobile" ? { ...devices["Pixel 7"] } : mode === "tablet" ? { viewport: { width: 768, height: 1024 } } : { viewport: { width: 1440, height: 900 } },
);
const base = process.env.BASE ?? "http://localhost:3000";
if (process.env.LOGIN) {
  const [email, ...rest] = process.env.LOGIN.split(":");
  const res = await ctx.request.post(`${base}/api/auth/sign-in/email`, { data: { email, password: rest.join(":") }, headers: { origin: base } });
  console.log(`login ${email}: ${res.status()}`);
}
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
if (setup) {
  await page.goto(base + "/menu");
  await page.evaluate(setup);
}
await page.goto(base + path, { waitUntil: "networkidle" });
await page.waitForTimeout(900);
await page.screenshot({ path: out, fullPage: full === "1" });
const overflow = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);
console.log(`saved ${out}; horizontal overflow: ${overflow}px`);
if (errors.length) console.log("ERRORS:\n" + errors.slice(0, 8).join("\n"));
await browser.close();
