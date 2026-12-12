/**
 * `corepack pnpm db:seed`: CLI entry (the seed itself lives in run.ts).
 *
 *   db:seed                      insert what is missing; never overwrites or deletes existing rows
 *   db:seed -- --reset-orders    also re-create the seeded demo orders with fresh timestamps
 *   db:seed -- --force           allow running with NODE_ENV=production (catalogue, settings, content and the
 *                                owner only: no demo customer, no demo orders, no dev staff)
 */
import { DEV_STAFF, DEMO_PASSWORD } from "./data/people";
import { connect } from "./client";
import { runSeed } from "./run";

const args = new Set(process.argv.slice(2));
const IS_PROD = process.env.NODE_ENV === "production";
const log = (msg: string) => console.log(`[seed] ${msg}`);

async function main() {
  if (IS_PROD && !args.has("--force")) {
    throw new Error("Refusing to seed with NODE_ENV=production. Re-run with --force if you really mean it.");
  }
  const resetOrders = args.has("--reset-orders");
  const { db, close } = connect();
  try {
    const summary = await runSeed(db, {
      now: Date.now(),
      isProd: IS_PROD,
      ownerEmail: process.env.OWNER_EMAIL || undefined,
      guestSecret: process.env.GUEST_TOKEN_SECRET || undefined,
      resetOrders,
      log,
    });
    log(`done. ${summary.created} order(s) created${resetOrders ? " (orders reset)" : ""}.`);
    if (!IS_PROD) log(`demo customer: amine.benali@example.dz / ${DEMO_PASSWORD}`);
    if (!IS_PROD) log(`dev staff (ALLOW_DEV_STAFF_LOGIN=true): ${DEV_STAFF.map((s) => s.email).join(", ")}`);
    for (const link of summary.guestLinks) log(`guest tracking: ${link}`);
  } finally {
    await close();
  }
}

main().catch((err) => {
  console.error("[seed] failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
