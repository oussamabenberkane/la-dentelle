/**
 * Raw SQL witness for the wiring specs (E2E_WIRING). `support/db.ts` only exposes a few fixed helpers, and several
 * specs here need to read a row back or backdate a timestamp. Same guard as every other e2e entry point:
 * `loadTestEnv()` refuses to run without `.env.test.local`.
 */
import { Pool } from "@neondatabase/serverless";
import { loadTestEnv } from "../support/env";

export async function sql<T = Record<string, unknown>>(query: string, params: unknown[] = []): Promise<T[]> {
  const { vars } = loadTestEnv();
  const pool = new Pool({ connectionString: vars.DATABASE_URL_UNPOOLED || vars.DATABASE_URL, max: 1 });
  try {
    const res = await pool.query(query, params);
    return res.rows as T[];
  } finally {
    await pool.end();
  }
}

/** Short unique suffix for rows a spec creates (`e2e-<tag>-<stamp>`). */
export const stamp = () => Date.now().toString(36);
