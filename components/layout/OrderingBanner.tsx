import { connection } from "next/server";
import { getT } from "@/lib/i18n/server";
import { getOrderingStatus } from "@/lib/server/settings/queries";
import { requestNow } from "@/lib/storefront/clock";
import { DismissibleOrderingBanner } from "./DismissibleOrderingBanner";

/**
 * Dismissible notice at the top of the page when ordering is closed, paused, or manually opened. Request-time
 * (opening hours depend on "now"), so render it inside <Suspense fallback={null}>. A manual opening
 * shows its own notice; a normal open interval takes no space. The cart can still be built when closed.
 */
export async function OrderingBanner() {
  await connection();
  let status;
  try {
    status = await getOrderingStatus(requestNow());
  } catch {
    return null;
  }
  const message = status.orderingOverride === "open" && status.state === "open" ? "Commandes ouvertes" : status.message;
  if (!message) return null;
  const t = await getT();
  return <DismissibleOrderingBanner message={t(message)} icon={status.state === "paused" ? "pause_circle" : "schedule"} closeLabel={t("Fermer")} />;
}
