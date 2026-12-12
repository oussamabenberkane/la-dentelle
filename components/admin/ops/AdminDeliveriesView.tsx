"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/admin/ui/Layout";
import { EmptyState, ErrorState, Skeleton } from "@/components/admin/ui/States";
import { StatusBadge } from "@/components/admin/ui/StatusBadge";
import type { BoardOrderDTO, OrderBoardDTO } from "@/lib/contracts/orders";
import { useOrderFeed } from "./use-order-feed";

const sections = [
  { statuses: ["en_route"], title: "En livraison" },
  { statuses: ["prete"], title: "À récupérer au restaurant" },
  { statuses: ["preparation", "confirmee"], title: "Bientôt prêtes" },
] as const;

export function AdminDeliveriesView({ initial }: { initial: OrderBoardDTO | null }) {
  const tr = useT();
  const { board, status } = useOrderFeed({ initial });
  const assigned = (board?.orders ?? []).filter((order) => order.courier && order.status !== "en_attente");
  const grouped = sections.map(({ statuses, title }) => ({
    key: statuses[0],
    title,
    orders: assigned.filter((order) => (statuses as readonly string[]).includes(order.status)),
  })).filter((section) => section.orders.length > 0);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={tr("Livraisons")} description={tr("{length} en cours", { length: assigned.length })} />
      {status === "expired" ? (
        <ErrorState title={tr("Session expirée")} message={tr("Reconnectez-vous pour retrouver vos livraisons.")} />
      ) : status === "loading" && !board ? (
        <div role="status" aria-busy="true" className="grid gap-3">
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-40 rounded-xl" />
        </div>
      ) : assigned.length === 0 ? (
        <EmptyState icon="two_wheeler" title={tr("Aucune livraison pour le moment")} />
      ) : (
        <div className="grid gap-6">
          {grouped.map((section) => (
            <section key={section.key} className="grid gap-3" aria-label={`${tr(section.title)} : ${section.orders.length}`}>
              <h2 className="text-label-lg font-bold text-on-surface">{tr(section.title)} ({section.orders.length})</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {section.orders.map((order: BoardOrderDTO) => (
                  <Link key={order.id} href={`/admin/commandes/${encodeURIComponent(order.id)}`} className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 hover:border-primary focus-visible:outline-2 focus-visible:outline-primary">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-headline-sm font-bold tabular text-on-surface">{order.id}</span>
                      <StatusBadge status={order.status} />
                    </div>
                    <p className="mt-2 text-body-md text-on-surface">{order.customerName} · {order.area}</p>
                    <p className="mt-1 text-body-sm text-on-surface-variant">{tr("Livreur")} : {order.courier?.displayName}</p>
                    {order.deliveryIssue && (
                      <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-error-container px-2.5 py-1.5 text-body-sm font-bold text-on-error-container">
                        <Icon name="error" size={16} className="mt-0.5 shrink-0" />
                        {order.deliveryIssue.reason}
                      </p>
                    )}
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
