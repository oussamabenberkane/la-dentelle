import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { pageGate } from "@/components/admin/guard";
import { CourierView } from "@/components/admin/ops/CourierView";
import type { OrderBoardDTO } from "@/lib/contracts/orders";
import { orderIdSchema } from "@/lib/contracts/primitives";
import { getMyAvailability, getOrderBoard } from "@/lib/server/orders/board";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Livraison") };
}

/**
 * Dynamic `[id]` route with no `generateStaticParams`: the root layout's `usePathname` cannot be prerendered, so
 * the route blocks on the server (per the Next 16 "blocking-prerender-client-hook" fix). Same as the other admin `[id]` pages.
 */
export const instant = false;

/**
 * One delivery, focused. A courier cannot read order details through `orders:read`, so this screen shows
 * what the courier feed carries (the same data as the list), filtered to the order.
 */
export default async function LivraisonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gate = await pageGate("deliveries:own", `/admin/livraisons/${id}`, { redirectDenied: true });
  if (!gate.ok) return gate.element;
  const parsed = orderIdSchema.safeParse(id);
  if (gate.viewer.staff.role === "admin") redirect(`/admin/commandes/${encodeURIComponent(id)}`);
  const board = await getOrderBoard(gate.viewer, undefined).catch((): OrderBoardDTO | null => null);
  const available = await getMyAvailability(gate.viewer.staff.id).catch(() => true);
  return <CourierView initial={board} staffId={gate.viewer.staff.id} focusId={parsed.success ? parsed.data : id} available={available} />;
}
