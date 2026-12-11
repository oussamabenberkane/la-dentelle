/**
 * `corepack pnpm exec tsx db/seed/replace-content.ts --yes`
 *
 * DESTRUCTIVE: replaces the menu, the home page, the settings and the opening hours with the seed data,
 * and deletes the seeded demo orders. Other orders, accounts, staff and saved addresses are kept. A JSON backup of everything
 * deleted is written to content/ first. Run `db:migrate` before.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { inArray } from "drizzle-orm";
import * as s from "../schema";
import { connect } from "./client";
import { SEED_ORDERS } from "./data/orders";
import { seedCatalogue, seedContent, seedSettings } from "./run";

async function main() {
  if (!process.argv.includes("--yes")) throw new Error("This deletes the menu and the demo orders. Re-run with --yes.");
  const { db, close } = connect();
  try {
    const tables = {
      orders: s.orders,
      orderLines: s.orderLines,
      orderEvents: s.orderEvents,
      courierPositions: s.courierPositions,
      products: s.products,
      productLabels: s.productLabels,
      categories: s.categories,
      labels: s.labels,
      heroSlides: s.heroSlides,
      homeSections: s.homeSections,
      homeSectionProducts: s.homeSectionProducts,
      promoRibbon: s.promoRibbon,
      settings: s.settings,
      openingHours: s.openingHours,
    };
    const backup: Record<string, unknown> = {};
    for (const [name, table] of Object.entries(tables)) backup[name] = await db.select().from(table);
    mkdirSync("content", { recursive: true });
    const file = `content/backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    writeFileSync(file, JSON.stringify(backup, null, 2));
    console.log(`[replace] backup written to ${file}`);

    await db.transaction(async (tx) => {
      await tx.delete(s.orders).where(inArray(s.orders.id, SEED_ORDERS.map((o) => o.id)));
      // Order matters: children cascade from these; categories are referenced by products.
      for (const table of [s.homeSections, s.heroSlides, s.products, s.categories, s.labels, s.promoRibbon, s.settings, s.openingHours]) {
        await tx.delete(table);
      }
      await seedCatalogue(tx);
      await seedSettings(tx);
      await seedContent(tx);
    });
    console.log("[replace] done.");
  } finally {
    await close();
  }
}

main().catch((err) => {
  console.error("[replace] failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
