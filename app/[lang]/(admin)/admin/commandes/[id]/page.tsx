import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageGate } from "@/components/admin/guard";
import { OrderDetailView } from "@/components/admin/ops/OrderDetailView";
import { can } from "@/lib/server/auth/dal";
import { getOrderAdmin, listAssignableCouriers, type AssignableCourierDTO } from "@/lib/server/orders/admin-queries";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Commande") };
}

/**
 * Dynamic `[id]` route with no `generateStaticParams`: the root layout's `usePathname` cannot be prerendered, so
 * the route blocks on the server (per the Next 16 "blocking-prerender-client-hook" fix). Same as the other admin `[id]` pages.
 */
export const instant = false;

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gate = await pageGate("orders:read", `/admin/commandes/${id}`, { redirectDenied: true });
  if (!gate.ok) return gate.element;
  const { viewer } = gate;
  const [order, couriers] = await Promise.all([
    getOrderAdmin(id),
    can(viewer, "orders:assign") ? listAssignableCouriers().catch((): AssignableCourierDTO[] => []) : Promise.resolve([] as AssignableCourierDTO[]),
  ]);
  if (!order) notFound();
  return <OrderDetailView order={order} viewer={{ role: viewer.staff.role, staffId: viewer.staff.id, permissions: viewer.staff.permissions }} couriers={couriers} />;
}
