import "server-only";
import { after } from "next/server";

/**
 * Runs work after the response is sent (`after()`), so email and hooks never block a sign-in.
 * Outside a request scope (a script) `after` throws: the promise then just runs detached.
 * Failures are logged without personal data and never surface to the caller.
 */
export function runInBackground(work: () => Promise<unknown>, label: string): void {
  const guarded = async () => {
    try {
      await work();
    } catch (err) {
      console.error(`[auth] background task "${label}" failed:`, err instanceof Error ? err.message : err);
    }
  };
  try {
    after(guarded);
  } catch {
    void guarded();
  }
}
