import "server-only";
import { env } from "@/lib/server/env";

/** True when Google credentials are set; the sign-in screen hides the Google button otherwise. */
export function isGoogleSignInEnabled(): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}
