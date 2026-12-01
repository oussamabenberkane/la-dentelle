import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isAuthError } from "@/lib/server/auth/errors";
import { getMyOrders, getOrderForViewer, isGuestLinkExpiredFor } from "@/lib/server/orders/queries";
import { getTrackingForViewer } from "@/lib/server/tracking/tracking";
import { LinkExpired } from "./LinkExpired";
import { TrackingEmpty, TrackingView } from "./TrackingView";

/**
 * Request-time read for `/suivi` (render inside <Suspense>). With `?id` (and `?t` for guests) it loads
 * the order and a first tracking snapshot, so the page paints with data and then polls. Without `?id`
 * a signed-in customer is sent to their most recent active order.
 */
export async function TrackingData({ id, token }: { id?: string; token?: string }) {
  // Live order data and timestamps: never part of the prerendered shell.
  await connection();
  if (!id) {
    const mine = await getMyOrders().catch((error: unknown) => {
      if (isAuthError(error)) return null;
      throw error;
    });
    if (!mine) return <TrackingEmpty reason="none" signedIn={false} />;
    const target = mine.find((o) => o.status !== "livree" && o.status !== "refusee" && o.status !== "annulee") ?? mine[0];
    if (target) redirect(`/suivi?id=${encodeURIComponent(target.id)}`);
    return <TrackingEmpty reason="none" signedIn />;
  }
  const order = await getOrderForViewer(id, token ?? null);
  if (!order) {
    if (await isGuestLinkExpiredFor(id, token ?? null)) return <LinkExpired next={`/suivi?id=${encodeURIComponent(id)}`} />;
    return <TrackingEmpty reason="unknown" signedIn={false} />;
  }
  const tracking = await getTrackingForViewer(order.id, token ?? null);
  return <TrackingView order={order} initial={tracking} token={token ?? null} />;
}
