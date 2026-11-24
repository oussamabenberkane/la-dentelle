/**
 * Database client for the seed. Deliberately independent of `lib/server/*`: those modules import
 * `server-only`, which throws outside the Next server bundle (tsx). Reads `.env*` like Next does.
 */
import { loadEnvConfig } from "@next/env";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "../schema";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

export function connect() {
  // Direct connection preferred for a long multi-statement run; the pooled one works too.
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Put your Neon connection string in .env.local (see .env.example).");
  }
  const pool = new Pool({ connectionString: url, max: 1 });
  pool.on("error", (err: Error) => console.error("[seed] pool error:", err.message));
  const db = drizzle({ client: pool, schema });
  return { db, close: () => pool.end() };
}

export type SeedDb = ReturnType<typeof connect>["db"];
export type SeedTx = Parameters<Parameters<SeedDb["transaction"]>[0]>[0];
