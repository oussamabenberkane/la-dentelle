import type { CustomerProfileDTO } from "@/lib/contracts/account";
import { getMyProfile } from "@/lib/server/account/queries";
import { isAuthError } from "@/lib/server/auth/errors";
import { CheckoutView } from "./CheckoutView";

/**
 * Request-time data for the checkout (render inside <Suspense>): for a
 * signed-in customer, their profile (prefill, saved addresses). A guest simply gets
 * `null`: the guest path (optional email) is the same page.
 */
export async function CheckoutData() {
  let profile: CustomerProfileDTO | null = null;
  try {
    profile = await getMyProfile();
  } catch (error) {
    if (!isAuthError(error)) throw error;
  }
  return <CheckoutView profile={profile} />;
}
