import "server-only";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "@/db/schema";
import { env } from "./env";

/**
 * Database access (Neon Postgres, Drizzle).
 *
 * Driver mode: `drizzle-orm/neon-serverless` over a `@neondatabase/serverless` **Pool**
 * (WebSocket). Unlike the `neon-http` driver, it supports interactive transactions
 * (`db.transaction(async (tx) => …)`), which ORDERS needs to place an order atomically. Node 22+
 * ships a global WebSocket, so no `ws` package is needed (we run Node ≥ 22).
 *
 * The pool is created lazily on the first `getDb()` call (so importing this module never needs
 * DATABASE_URL, e.g. during `next build`) and reused across requests of the same instance.
 * Use the Node.js runtime for any route that touches the database.
 */

const globalForDb = globalThis as unknown as { __dentelleDb?: ReturnType<typeof create> };

function create() {
  const pool = new Pool({
    connectionString: env.DATABASE_URL,
    max: 5,
    // Drop idle sockets quickly: a frozen serverless instance must not keep stale connections.
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  // An idle client erroring (e.g. the server closed it) must not crash the process.
  pool.on("error", (err: Error) => console.error("[db] pool error:", err.message));
  return drizzle({ client: pool, schema });
}

export type Db = ReturnType<typeof create>;
/** The `tx` handed to `db.transaction` callbacks. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export function getDb(): Db {
  // globalThis keeps one pool across hot reloads in `next dev`.
  return (globalForDb.__dentelleDb ??= create());
}
