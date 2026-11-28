import type { CustomerProfileDTO } from "@/lib/contracts/account";
import type { PromoDTO } from "@/lib/contracts/promos";
import { getMyProfile } from "@/lib/server/account/queries";
import { isAuthError } from "@/lib/server/auth/errors";
import { getMyPromos } from "@/lib/server/promos/queries";
import { getZones } from "@/lib/server/zones/queries";
import { CheckoutView } from "./CheckoutView";

/**
 * Request-time data for the checkout (render inside <Suspense>): the zones (cached), and, for a
 * signed-in customer, their profile (prefill, saved addresses) and promo codes. A guest simply gets
 * `null` / `[]`: the guest path (optional email, Turnstile) is the same page.
 */
export async function CheckoutData() {
  const zones = await getZones();
  let profile: CustomerProfileDTO | null = null;
  let promos: PromoDTO[] = [];
  try {
    [profile, promos] = await Promise.all([getMyProfile(), getMyPromos()]);
  } catch (error) {
    if (!isAuthError(error)) throw error;
  }
  return <CheckoutView zones={zones} profile={profile} promos={promos} />;
}
