/**
 * Test-branch database helpers (never imported by product code). Every entry point re-checks the guard
 * in env.ts through `loadTestEnv()` before opening a connection.
 */
import { spawnSync } from "node:child_process";
import { Pool } from "@neondatabase/serverless";
import { loadTestEnv } from "./env";

function run(cmd: string): void {
  const { vars } = loadTestEnv();
  const res = spawnSync(cmd, { shell: true, stdio: "inherit", env: { ...process.env, ...vars } });
  if (res.status !== 0) throw new Error(`e2e: "${cmd}" failed with exit code ${res.status}`);
}

export const migrate = () => run("corepack pnpm db:migrate");
export const seed = () => run("corepack pnpm db:seed");
/** Rewrites the demo orders (documented re-seed). Used between order-lifecycle specs. */
export const resetOrders = () => run("corepack pnpm db:seed -- --reset-orders");

async function withPool<T>(fn: (q: (sql: string, params?: unknown[]) => Promise<void>) => Promise<T>): Promise<T> {
  const { vars } = loadTestEnv();
  const pool = new Pool({ connectionString: vars.DATABASE_URL_UNPOOLED || vars.DATABASE_URL, max: 1 });
  try {
    return await fn(async (sql, params) => {
      await pool.query(sql, params);
    });
  } finally {
    await pool.end();
  }
}

export interface HoursRange {
  weekday: number; // 0 = Sunday … 6 = Saturday
  opens: string; // "HH:MM"
  closes: string; // "HH:MM"; closes <= opens runs past midnight
}

/** Replaces the weekly schedule. */
export async function setOpeningHours(ranges: HoursRange[]): Promise<void> {
  await withPool(async (q) => {
    await q("delete from opening_hours");
    for (const r of ranges) await q("insert into opening_hours (weekday, opens, closes) values ($1, $2, $3)", [r.weekday, r.opens, r.closes]);
  });
}

/** Test-only schedule: open 24 h every day. `closes <= opens` means "past midnight", so 00:00 to 00:00 is a full day. */
export const openAllDay = () => setOpeningHours([0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opens: "00:00", closes: "00:00" })));

/** For the one closed-state test: a schedule that is never open right now (a single minute, 12 h away is enough). */
export async function closeNow(): Promise<void> {
  await setOpeningHours([]);
}

export async function removeClosures(): Promise<void> {
  await withPool(async (q) => {
    await q("delete from closures");
  });
}

export async function setPaused(paused: boolean): Promise<void> {
  await withPool(async (q) => {
    await q("update settings set ordering_paused = $1 where id = 1", [paused]);
  });
}
