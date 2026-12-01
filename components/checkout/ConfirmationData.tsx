import { connection } from "next/server";
import { getOrderForViewer } from "@/lib/server/orders/queries";
import { ConfirmationView } from "./ConfirmationView";

/** Request-time read of the order (account owner, or guest with the tracking token). Render inside <Suspense>. */
export async function ConfirmationData({ id, token }: { id?: string; token?: string }) {
  await connection();
  const order = id ? await getOrderForViewer(id, token ?? null) : null;
  return <ConfirmationView order={order} token={token ?? null} />;
}
