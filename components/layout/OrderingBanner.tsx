import { connection } from "next/server";
import { getOrderingStatus } from "@/lib/server/settings/queries";
import { requestNow } from "@/lib/storefront/clock";
import { Icon } from "@/components/ui/Icon";

/**
 * Slim notice under the header when the restaurant is closed or ordering is paused. Request-time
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
  return (
    <div role="status" className="border-b border-outline-variant/30 bg-surface-container-high">
      <p className="mx-auto flex max-w-[1320px] items-start gap-2 px-4 py-2.5 text-body-sm text-on-surface xs:px-margin md:items-center md:px-6">
        <Icon name={status.state === "paused" ? "pause_circle" : "schedule"} size={18} className="mt-0.5 shrink-0 text-secondary md:mt-0" />
        <span>
          <strong className="font-semibold text-primary">{status.message}</strong>{" "}
          <span className="text-on-surface-variant">Vous pouvez préparer votre panier en attendant.</span>
        </span>
      </p>
    </div>
  );
}
