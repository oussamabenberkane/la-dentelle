/**
 * Loads `.env.test.local` and refuses to run against anything that could be the dev database.
 *
 * Why this exists: the e2e suite resets orders, creates accounts and changes opening hours. It must
 * only ever touch a separate Neon test branch. The values are injected into `process.env` by
 * `playwright.config.ts` (and passed to the web server), and Next's `loadEnvConfig` never overrides
 * variables that are already set, so `.env.local` cannot leak the dev DB in.
 */
import fs from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";

const ROOT = path.resolve(__dirname, "..", "..");
/** `E2E_ENV_FILE` lets tooling point at another file (the guards below still apply). */
export const TEST_ENV_FILE = process.env.E2E_ENV_FILE ? path.resolve(process.env.E2E_ENV_FILE) : path.join(ROOT, ".env.test.local");

function read(file: string): Record<string, string> {
  if (!fs.existsSync(file)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(parseEnv(fs.readFileSync(file, "utf8")))) if (v !== undefined) out[k] = v;
  return out;
}

/** Host part of a Postgres URL (the Neon endpoint id), or "" if it does not parse. */
export function dbHost(url: string | undefined): string {
  if (!url) return "";
  try {
    // Neon pooled and direct URLs of one branch differ only by "-pooler" in the host.
    return new URL(url).host.replace("-pooler", "").toLowerCase();
  } catch {
    return "";
  }
}

export interface TestEnv {
  vars: Record<string, string>;
  port: number;
  baseURL: string;
}

export function loadTestEnv(): TestEnv {
  if (!fs.existsSync(TEST_ENV_FILE)) {
    throw new Error(
      [
        "e2e: .env.test.local is missing.",
        "Create it from .env.test.example with the connection strings of a SEPARATE Neon branch (never the dev database).",
        "See docs/qa/E2E.md.",
      ].join("\n"),
    );
  }
  const vars = read(TEST_ENV_FILE);
  const url = vars.DATABASE_URL_UNPOOLED || vars.DATABASE_URL;
  if (!url) throw new Error("e2e: DATABASE_URL is not set in .env.test.local.");

  // Guard 1: the test database must not be the dev database of .env.local / .env.
  const dev = { ...read(path.join(ROOT, ".env")), ...read(path.join(ROOT, ".env.local")) };
  const testHost = dbHost(url);
  // Explicit owner opt-out (2026-11-30): the owner accepts that the suite uses the dev database and its demo data.
  const allowDev = vars.E2E_ALLOW_DEV_DATABASE === "yes";
  for (const key of allowDev ? [] : (["DATABASE_URL", "DATABASE_URL_UNPOOLED"] as const)) {
    const devHost = dbHost(dev[key]);
    if (devHost && testHost && devHost === testHost) {
      throw new Error(`e2e: the test database host (${testHost}) is the same as ${key} in .env.local. Refusing to run against the dev database.`);
    }
    const testOther = dbHost(vars[key]);
    if (testOther && devHost && testOther === devHost) {
      throw new Error(`e2e: ${key} in .env.test.local points at the dev database host. Refusing to run.`);
    }
  }
  // Guard 2: an explicit marker, so a copy-paste of the dev file cannot pass by accident.
  if (vars.E2E_TEST_DATABASE !== "yes") {
    throw new Error('e2e: set E2E_TEST_DATABASE=yes in .env.test.local to confirm the database is a dedicated test branch.');
  }

  const port = Number(vars.E2E_PORT || 3200);
  const merged: Record<string, string> = {
    // Only honoured by `next dev`: production builds force the dev staff login off (see docs/qa/E2E.md).
    ALLOW_DEV_STAFF_LOGIN: "true",
    // Test-only cache-busting route (/api/test/revalidate); forced off in production builds.
    E2E_TEST_HOOKS: "true",
    ...vars,
    BETTER_AUTH_URL: vars.BETTER_AUTH_URL || `http://localhost:${port}`,
    NEXT_PUBLIC_SITE_URL: vars.NEXT_PUBLIC_SITE_URL || `http://localhost:${port}`,
  };
  return { vars: merged, port, baseURL: `http://localhost:${port}` };
}
