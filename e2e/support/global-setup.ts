import { loadTestEnv } from "./env";
import { bustCaches } from "./cache";
import { migrate, openAllDay, removeClosures, seed, setPaused } from "./db";

/**
 * Runs once before the web server's first test: guard, migrate the TEST branch, seed it, then make the
 * restaurant open 24 h a day so order specs never depend on the clock. The closed-state spec sets
 * real hours itself (`closeNow()`) and restores `openAllDay()` afterwards.
 */
export default async function globalSetup(): Promise<void> {
  loadTestEnv(); // throws if .env.test.local is missing or points at the dev database
  migrate();
  seed();
  await openAllDay();
  await removeClosures();
  await setPaused(false);
  // Settings are cached for up to an hour: expire them so the reset above is what the server serves.
  // The route only exists on a server started with E2E_TEST_HOOKS=true; a server that is not up yet or a
  // production build simply keeps its cache, which is correct for a fresh start.
  try {
    await bustCaches("settings", "catalogue", "zones");
  } catch {
    // no running server or hooks disabled
  }
}
