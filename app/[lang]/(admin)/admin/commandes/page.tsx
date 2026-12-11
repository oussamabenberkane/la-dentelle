import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { pageGate } from "@/components/admin/guard";
import { OrderBoard } from "@/components/admin/ops/OrderBoard";
import type { OrderBoardDTO } from "@/lib/contracts/orders";
import { orderIdSchema } from "@/lib/contracts/primitives";
import { can } from "@/lib/server/auth/dal";
import { getOrderBoard } from "@/lib/server/orders/board";
import { listAssignableCouriers, type AssignableCourierDTO } from "@/lib/server/orders/admin-queries";
import { getPauseState } from "@/lib/server/settings/admin-queries";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Commandes") };
}

/**
 * Live order board. The first snapshot is read on the server (no empty flash); the client then polls
 * `/api/admin/feed`. Couriers are sent to their own screen. `?id=LD-…` (links from the customer page)
 * opens that order's detail, whether or not it is still on the board.
 */
export default async function CommandesPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const gate = await pageGate("orders:read", "/admin/commandes", { redirectDenied: true });
  if (!gate.ok) return gate.element;
  const { id } = await searchParams;
  if (id && orderIdSchema.safeParse(id).success) redirect(`/admin/commandes/${encodeURIComponent(id.toUpperCase())}`);

  const { viewer } = gate;
  const [board, couriers, pause] = await Promise.all([
    getOrderBoard(viewer, undefined).catch((): OrderBoardDTO | null => null), // the client retries with backoff
    can(viewer, "orders:assign") ? listAssignableCouriers().catch((): AssignableCourierDTO[] => []) : Promise.resolve([] as AssignableCourierDTO[]),
    can(viewer, "settings:write") || can(viewer, "orders:accept") ? getPauseState().catch(() => null) : Promise.resolve(null),
  ]);

  return (
    <OrderBoard
      initial={board}
      viewer={{ role: viewer.staff.role, staffId: viewer.staff.id, permissions: viewer.staff.permissions }}
      couriers={couriers}
      pause={pause ? { paused: pause.paused } : null}
    />
  );
}
