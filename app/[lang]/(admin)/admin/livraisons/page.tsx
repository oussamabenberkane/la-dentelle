import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { pageGate } from "@/components/admin/guard";
import { CourierView } from "@/components/admin/ops/CourierView";
import { AdminDeliveriesView } from "@/components/admin/ops/AdminDeliveriesView";
import type { OrderBoardDTO } from "@/lib/contracts/orders";
import { getMyAvailability, getOrderBoard } from "@/lib/server/orders/board";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Livraisons") };
}

/** Courier screen (`deliveries:own`). The first snapshot is server-read; the client then polls the feed. */
export default async function LivraisonsPage() {
  const gate = await pageGate("deliveries:own", "/admin/livraisons", { redirectDenied: true });
  if (!gate.ok) return gate.element;
  const board = await getOrderBoard(gate.viewer, undefined).catch((): OrderBoardDTO | null => null);
  if (gate.viewer.staff.role === "admin") return <AdminDeliveriesView initial={board} />;
  const available = await getMyAvailability(gate.viewer.staff.id).catch(() => true);
  return <CourierView initial={board} staffId={gate.viewer.staff.id} available={available} />;
}
