/**
 * Starts `next dev` (or `next start` with E2E_PROD=1 after a build) on the test port with the test env, for
 * agents/humans who run specs repeatedly with `E2E_REUSE=1` (no rebuild per run). Not part of the suite.
 */
import { spawn } from "node:child_process";
import { loadTestEnv } from "./env";

const env = loadTestEnv();
const args = process.env.E2E_PROD === "1" ? ["exec", "next", "start", "-p", String(env.port)] : ["exec", "next", "dev", "-p", String(env.port)];
const child = spawn("corepack", ["pnpm", ...args], { stdio: "inherit", shell: true, env: { ...process.env, ...env.vars } });
child.on("exit", (code) => process.exit(code ?? 0));
