import { redirect } from "next/navigation";
import { getMyProfile } from "@/lib/server/account/queries";
import { getViewer } from "@/lib/server/auth/dal";
import { isAuthError } from "@/lib/server/auth/errors";
import { getMyOrders } from "@/lib/server/orders/queries";
import { getMyPromos } from "@/lib/server/promos/queries";
import { getZones } from "@/lib/server/zones/queries";
import { AccountView } from "./AccountView";

/** Request-time reads for `/compte` (render inside <Suspense>). Signed out → the login, coming back here. */
export async function AccountData() {
  const data = await Promise.all([getMyProfile(), getMyOrders(), getMyPromos(), getZones(), getViewer()]).catch((error: unknown) => {
    if (isAuthError(error)) return null;
    throw error;
  });
  if (!data) redirect("/connexion?next=%2Fcompte");
  const [profile, orders, promos, zones, viewer] = data;
  return <AccountView profile={profile} orders={orders} promos={promos} zones={zones} isStaff={viewer?.kind === "staff"} />;
}
