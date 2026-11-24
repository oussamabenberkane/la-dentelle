import "server-only";

/**
 * STUB for ORDERS (wave 3): handed over, ORDERS replaces the body.
 *
 * Called by AUTH from the Better Auth user-created hook (credential and social sign-ups). ORDERS
 * issues the customer's personal welcome promo code (config in `settings.welcome_promo_*`) and
 * sends the welcome email (via `after()`).
 */
export async function onCustomerCreated(userId: string): Promise<void> {
  void userId;
}
