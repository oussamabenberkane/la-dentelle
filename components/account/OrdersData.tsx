import { redirect } from "next/navigation";
import { isAuthError } from "@/lib/server/auth/errors";
import { getMyOrders } from "@/lib/server/orders/queries";
import { OrdersView } from "@/components/orders/OrdersView";

/** Request-time read for `/compte/commandes` (render inside <Suspense>). */
export async function OrdersData() {
  const orders = await getMyOrders().catch((error: unknown) => {
    if (isAuthError(error)) return null;
    throw error;
  });
  if (!orders) redirect("/connexion?next=%2Fcompte%2Fcommandes");
  return <OrdersView orders={orders} />;
}
