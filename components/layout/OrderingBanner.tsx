import { connection } from "next/server";
import { getT } from "@/lib/i18n/server";
import { getOrderingStatus } from "@/lib/server/settings/queries";
import { requestNow } from "@/lib/storefront/clock";
import { DismissibleOrderingBanner } from "./DismissibleOrderingBanner";

/**
 * Dismissible notice at the top of the page when the restaurant is closed or ordering is paused. Request-time
 * (opening hours depend on "now"), so render it inside <Suspense fallback={null}>. Renders nothing
 * when open, so it takes no space. The cart can still be built; only the confirmation is blocked.
 */
export async function OrderingBanner() {
  await connection();
  let status;
  try {
    status = await getOrderingStatus(requestNow());
  } catch {
    return null;
  }
  if (status.state === "open" || !status.message) return null;
  const t = await getT();
  return <DismissibleOrderingBanner message={t(status.message)} icon={status.state === "paused" ? "pause_circle" : "schedule"} closeLabel={t("Fermer")} />;
}
