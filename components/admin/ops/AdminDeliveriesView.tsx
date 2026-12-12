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
    <div>
      <PageHeader title={tr("Livraisons")} description={tr("{length} en cours", { length: assigned.length })} />
      {status === "expired" ? (
        <ErrorState title={tr("Session expirée")} message={tr("Reconnectez-vous pour retrouver vos livraisons.")} />
      ) : status === "loading" && !board ? (
        <div role="status" aria-busy="true" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="hidden h-32 rounded-2xl xl:block" />
        </div>
      ) : assigned.length === 0 ? (
        <EmptyState icon="two_wheeler" title={tr("Aucune livraison pour le moment")} />
      ) : (
        <div className="grid gap-8">
          {grouped.map((section) => (
            <section key={section.key} className="grid gap-3" aria-label={`${tr(section.title)} : ${section.orders.length}`}>
              <h2 className="flex items-center gap-2 text-label-lg font-semibold text-on-surface">
                {tr(section.title)}
                <span className="tabular grid min-w-6 place-items-center rounded-full bg-(--adm-lime) px-1.5 text-label-md">{section.orders.length}</span>
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {section.orders.map((order: BoardOrderDTO) => (
                  <Link
                    key={order.id}
                    href={`/admin/commandes/${encodeURIComponent(order.id)}`}
                    className="adm-panel grid gap-3 p-4 transition-colors hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="tabular text-headline-sm font-bold tracking-tight text-on-surface">{order.id}</span>
                      <StatusBadge status={order.status} />
                    </div>
                    <div className="grid gap-1.5 text-body-sm">
                      <p className="flex min-w-0 items-center gap-2 text-on-surface">
                        <Icon name="person" size={18} className="shrink-0 text-on-surface-variant" />
                        <span className="min-w-0 truncate">{order.customerName}</span>
                      </p>
                      <p className="flex min-w-0 items-center gap-2 text-on-surface">
                        <Icon name="location_on" size={18} className="shrink-0 text-on-surface-variant" />
                        <span className="min-w-0 truncate">{order.area}</span>
                      </p>
                      <p className="flex min-w-0 items-center gap-2 text-on-surface-variant">
                        <Icon name="two_wheeler" size={18} className="shrink-0" />
                        <span className="min-w-0 truncate">{order.courier?.displayName}</span>
                      </p>
                    </div>
                    {order.deliveryIssue && (
                      <p className="flex items-start gap-1.5 rounded-xl bg-error-container px-3 py-2 text-body-sm font-semibold text-on-error-container">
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
