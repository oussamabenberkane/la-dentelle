import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageGate } from "@/components/admin/guard";
import { TicketView } from "@/components/admin/ops/TicketView";
import { PageHeader } from "@/components/admin/ui/Layout";
import { BackLink } from "@/components/admin/ui/States";
import { getOrderAdmin } from "@/lib/server/orders/admin-queries";

export const metadata: Metadata = { title: "Ticket" };

/**
 * Dynamic `[id]` route with no `generateStaticParams`: the root layout's `usePathname` cannot be prerendered, so
 * the route blocks on the server (per the Next 16 "blocking-prerender-client-hook" fix). Same as the other admin `[id]` pages.
 */
export const instant = false;

/** Print view: an 80 mm ticket preview with the print button. The handover code is never loaded here. */
export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gate = await pageGate("orders:read", `/admin/commandes/${id}/ticket`, { redirectDenied: true });
  if (!gate.ok) return gate.element;
  const order = await getOrderAdmin(id);
  if (!order) notFound();
  return (
    <>
      <PageHeader back={<BackLink href={`/admin/commandes/${order.id}`}>Commande {order.id}</BackLink>} title={`Ticket ${order.id}`} description="Aperçu au format 80 mm, tel qu'il sera imprimé." />
      <TicketView order={order} />
    </>
  );
}
