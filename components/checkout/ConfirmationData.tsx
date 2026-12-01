import { connection } from "next/server";
import { LinkExpired } from "@/components/tracking/LinkExpired";
import { getOrderForViewer, isGuestLinkExpiredFor } from "@/lib/server/orders/queries";
import { ConfirmationView } from "./ConfirmationView";

/** Request-time read of the order (account owner, or guest with the tracking token). Render inside <Suspense>. */
export async function ConfirmationData({ id, token }: { id?: string; token?: string }) {
  await connection();
  const order = id ? await getOrderForViewer(id, token ?? null) : null;
  if (!order && id && (await isGuestLinkExpiredFor(id, token ?? null))) {
    return <LinkExpired next={`/suivi?id=${encodeURIComponent(id)}`} />;
  }
  return <ConfirmationView order={order} token={token ?? null} />;
}
