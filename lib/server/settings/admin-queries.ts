import "server-only";
import type { StorefrontSettingsDTO } from "@/lib/contracts/settings";
import { algiersDateKey } from "@/lib/contracts/opening-hours";
import { requireStaff } from "../auth/dal";
import { requireAnyStaff } from "../catalogue/action-utils";
import { loadClosures, loadHours, loadSettingsRow, toRestaurantInfo } from "./read";

/**
 * Back-office settings reads. Never cached, authorized inside (throw `AuthError` for a signed-out
 * viewer or a wrong role: pages catch it with `isAuthError`).
 */

const DAY_MS = 86_400_000;

/** Same shape as the storefront read, read fresh; closures go back 30 days so recent ones can be reviewed. `settings:write`. */
export async function getAdminSettings(): Promise<StorefrontSettingsDTO> {
  await requireStaff("settings:write");
  const [row, hours, closures] = await Promise.all([
    loadSettingsRow(),
    loadHours(),
    loadClosures(algiersDateKey(Date.now() - 30 * DAY_MS)),
  ]);
  return {
    restaurant: toRestaurantInfo(row),
    freeDeliveryThreshold: row.freeDeliveryThreshold,
    deliveryFee: row.deliveryFee,
    etaMin: row.deliveryEtaMin,
    etaMax: row.deliveryEtaMax,
    hours,
    closures,
    paused: row.orderingPaused,
    pauseMessage: row.pauseMessage,
    orderingOverride: row.orderingOverride,
    orderingOverrideUntil: row.orderingOverrideUntil?.getTime() ?? null,
    weekendOrdering: row.weekendOrdering,
  };
}

/**
 * Current state of the pause switch, read fresh, for the kitchen board's toggle.
 * `settings:write` or `orders:accept` (the same rule as `setOrderingPaused`).
 */
export async function getPauseState(): Promise<{ paused: boolean; pauseMessage: string | null }> {
  await requireAnyStaff("settings:write", "orders:accept");
  const row = await loadSettingsRow();
  return { paused: row.orderingPaused, pauseMessage: row.pauseMessage };
}
