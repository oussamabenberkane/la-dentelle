import "server-only";
import { issueWelcomeCode, sendWelcomeCodeEmail } from "../promos/welcome";

/**
 * Called by AUTH from the Better Auth user-created hook (credential and social sign-ups), already
 * inside `after()` (see `lib/server/auth/background.ts`): it issues the customer's personal welcome
 * code (config in `settings.welcome_promo_*`, idempotent) and sends the welcome email. Both steps
 * are post-response work, so the email is awaited here instead of scheduling a second `after()`.
 * The caller logs failures; a failed email never blocks the sign-up.
 */
export async function onCustomerCreated(userId: string): Promise<void> {
  const issued = await issueWelcomeCode(userId);
  if (issued) await sendWelcomeCodeEmail(userId, issued);
}
