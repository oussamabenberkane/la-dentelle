"use client";

import { useFormat, useT } from "@/lib/i18n/client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { BtnAnchor, BtnLink } from "@/components/admin/ui/Btn";
import { PageHeader, Panel } from "@/components/admin/ui/Layout";
import { BackLink } from "@/components/admin/ui/States";
import { StatusBadge } from "@/components/admin/ui/StatusBadge";
import { cn } from "@/lib/cn";
import type { BoardOrderDTO } from "@/lib/contracts/orders";
import { isTerminalStatus, ORDER_STATUS_LABEL } from "@/lib/contracts/order-status";
import { formatPhone, formatTime } from "@/lib/format";
import type { AdminOrderDetailDTO, AssignableCourierDTO } from "@/lib/server/orders/admin-queries";
import { mapsLink, telHref } from "./constants";
import { OrderActions, type OpsViewer } from "./OrderActions";
import { useVisibleRefresh } from "./use-visible-refresh";

/** Full order for staff (docs/design/admin-ops.md §6). The handover code is not part of its data. */
export function OrderDetailView({ order, viewer, couriers }: { order: AdminOrderDetailDTO; viewer: OpsViewer; couriers: readonly AssignableCourierDTO[] }) {
  const tr = useT();
  const fmt = useFormat();
  const when = (ts: number) => fmt.dateTime(ts);
  const router = useRouter();
  useVisibleRefresh(10_000);
  const can = (p: OpsViewer["permissions"][number]) => viewer.permissions.includes(p);
  const reason = order.refusalReason ?? order.cancelReason;
  const closed = order.status === "refusee" || order.status === "annulee";

  return (
    <>
      <PageHeader
        back={<BackLink href="/admin/commandes">{tr("Commandes")}</BackLink>}
        title={order.id}
        description={tr("Reçue le {v0}.{v1}", { v0: when(order.createdAt), v1: order.etaAt && !closed && order.status !== "livree" ? ` Livraison prévue vers ${formatTime(order.etaAt)}.` : "" })}
        actions={
          <>
            <StatusBadge status={order.status} long className="min-h-8 px-3 text-label-lg" />
            <BtnLink href={`/admin/commandes/${order.id}/ticket`} variant="secondary" icon="print" target="_blank">
              {tr("Ticket")}
            </BtnLink>
          </>
        }
      />

      {closed && reason && (
        <p role="note" className="mb-4 flex items-start gap-2 rounded-2xl bg-error-container px-4 py-3 text-body-md text-on-error-container">
          <Icon name={order.status === "refusee" ? "block" : "cancel"} size={20} className="mt-0.5 shrink-0" />
          <span>
            <strong>{order.status === "refusee" ? tr("Commande refusée") : tr("Commande annulée")}.</strong>{" "}{tr("Motif :")}{" "}{reason}
          </span>
        </p>
      )}

      <dl className="adm-panel mb-4 grid grid-cols-2 divide-x divide-outline-variant overflow-hidden rtl:divide-x-reverse lg:grid-cols-4">
        <Fact label={tr("Total à encaisser")} emphasis>{fmt.price(order.total)}</Fact>
        <Fact label={tr("Paiement")} icon="payments">{tr("Espèces")}</Fact>
        <Fact label={order.etaAt && !closed && order.status !== "livree" ? tr("Livraison prévue") : tr("Articles")}>
          {order.etaAt && !closed && order.status !== "livree" ? formatTime(order.etaAt) : String(order.lines.reduce((n, l) => n + l.quantity, 0))}
        </Fact>
        <Fact label={tr("Livreur")} icon={order.courier ? "two_wheeler" : "person_add"} muted={!order.courier}>
          {order.courier ? order.courier.displayName : tr("Non assigné")}
        </Fact>
      </dl>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="order-2 grid min-w-0 content-start gap-4 lg:order-1">
          <Panel title={tr("Articles")} flush>
            <ul className="divide-y divide-outline-variant/70">
              {order.lines.map((l, i) => (
                <li key={i} className="flex items-start justify-between gap-4 px-4 py-3.5 sm:px-5">
                  <div className="min-w-0">
                    <p className="text-body-md text-on-surface">
                      <span className="tabular me-2 font-bold">{l.quantity} ×</span>
                      {l.name}
                    </p>
                    {l.note && <p className="mt-1.5 inline-block rounded-lg bg-secondary-container px-2.5 py-1 text-body-sm font-semibold text-on-secondary-fixed">« {l.note} »</p>}
                    <p className="tabular text-body-sm text-on-surface-variant">{fmt.price(l.unitPrice)}{" "}{tr("l'unité")}</p>
                  </div>
                  <span className="tabular whitespace-nowrap text-body-md font-bold text-on-surface">{fmt.price(l.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <dl className="grid gap-1.5 border-t border-outline-variant px-4 py-4 text-body-md sm:px-5">
              <Row label={tr("Sous-total")} value={fmt.price(order.subtotal)} />
              <Row label={tr("Livraison")} value={order.deliveryFee === 0 ? "Offerte" : fmt.price(order.deliveryFee)} />
              {order.discount > 0 && <Row label={tr("Réduction")} value={`-${fmt.price(order.discount)}`} />}
              <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-outline-variant pt-3">
                <dt className="text-label-lg font-bold text-on-surface">{tr("Total à encaisser")}</dt>
                <dd className="tabular whitespace-nowrap text-headline-sm font-bold text-on-surface">{fmt.price(order.total)}</dd>
              </div>
            </dl>
            <p className="flex items-center gap-2 border-t border-outline-variant px-4 py-3 text-body-sm text-on-surface sm:px-5">
              <Icon name="payments" size={18} className="text-on-surface-variant" />
              {tr("Paiement en espèces.")}
            </p>
          </Panel>

          <Panel title={tr("Historique")}>
            <ol className="relative grid gap-4">
              {order.events.map((e, i) => {
                const last = i === order.events.length - 1;
                return (
                  <li key={i} className="relative flex items-start gap-3">
                    {!last && <span aria-hidden className="absolute start-[0.4375rem] top-4 -bottom-4 w-px bg-outline-variant" />}
                    <span aria-hidden className={cn("relative mt-1 size-3.5 shrink-0 rounded-full border-2", last ? "border-primary-container bg-primary-container" : "border-(--adm-line-strong) bg-surface-container-lowest")} />
                    <div className="min-w-0 flex-1 text-body-sm">
                      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="font-bold text-on-surface">
                          {tr(ORDER_STATUS_LABEL[e.toStatus])} <span className="font-normal text-on-surface-variant">{tr("par")}{" "}{e.actor}</span>
                        </span>
                        <span className="tabular whitespace-nowrap text-on-surface-variant">
                          <span className="font-bold text-on-surface">{formatTime(e.at)}</span>{" "}{fmt.day(e.at)}
                        </span>
                      </p>
                      {e.reason && <p className="mt-0.5 text-on-surface">{tr("Motif :")}{" "}{e.reason}</p>}
                    </div>
                  </li>
                );
              })}
            </ol>
          </Panel>
        </div>

        <div className="order-1 grid min-w-0 content-start gap-4 lg:order-2">
          <Panel title={tr("Actions")}>
            <OrderActions
              order={order}
              viewer={viewer}
              couriers={couriers}
              detail
              onChanged={() => router.refresh()}
            />
            {isTerminalStatus(order.status) ? (
              <p className="text-body-sm text-on-surface-variant">{tr("Cette commande est terminée : aucune action n'est possible.")}</p>
            ) : (
              !can("orders:accept") && !can("orders:kitchen") && !can("orders:assign") && !can("orders:cancel") && <p className="text-body-sm text-on-surface-variant">{tr("Votre rôle ne permet aucune action sur cette commande.")}</p>
            )}
          </Panel>

          <Panel title={tr("Client et livraison")}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-body-md font-bold text-on-surface">{order.customerName}</p>
                <p className="text-body-sm text-on-surface-variant">{order.hasAccount ? tr("Client avec compte") : tr("Client invité")}</p>
              </div>
              <BtnAnchor href={telHref(order.phone)} variant="primary" icon="call" className="min-h-12 shrink-0 tabular">
                {formatPhone(order.phone)}
                <span className="sr-only">{" "}{tr(": appeler le client")}</span>
              </BtnAnchor>
            </div>
            {order.email && <p className="mt-1 break-all text-body-sm text-on-surface-variant">{order.email}</p>}

            <div className="mt-3 border-t border-outline-variant pt-3">
              <p className="text-body-md font-bold text-on-surface">{order.address.area}</p>
              {order.address.label && <p className="text-body-sm text-on-surface-variant">{order.address.label}</p>}
              <p className="mt-1 text-body-md text-on-surface">{order.address.street}</p>
              {order.address.building && <p className="text-body-md text-on-surface">{order.address.building}</p>}
              {order.address.instructions && (
                <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-surface-container-low px-2.5 py-1.5 text-body-sm text-on-surface">
                  <Icon name="info" size={16} className="mt-0.5 shrink-0 text-secondary" />
                  {order.address.instructions}
                </p>
              )}
              <BtnAnchor href={mapsLink(order.address)} target="_blank" rel="noopener noreferrer" variant="secondary" size="sm" icon="directions" className="mt-3 pointer-coarse:min-h-11">
                {tr("Ouvrir dans la carte")}
              </BtnAnchor>
            </div>
          </Panel>

        </div>
      </div>
    </>
  );
}

/**
 * The selected order of the board, as a side panel (lg+) or a sheet (below lg). Same blocks as the reference:
 * who and when, the lines, the delivery and the courier, the total in cash. The board data has no unit prices and
 * no sub-total, so only the total is shown (the full page has the rest). Two columns once the panel is wide enough.
 */
export function OrderPanelBody({ order }: { order: BoardOrderDTO }) {
  const tr = useT();
  const fmt = useFormat();
  const card = "rounded-2xl bg-surface-container-low px-4 py-3.5";
  const address = [order.street, order.building].filter(Boolean).join(", ");
  return (
    <div className="@container grid gap-4">
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-body-sm text-on-surface">
        <li className="flex items-center gap-1.5">
          <Icon name="calendar_month" size={18} className="shrink-0 text-on-surface-variant" />
          <span className="tabular" suppressHydrationWarning>{tr("Reçue à {time}", { time: formatTime(order.createdAt) })}</span>
        </li>
        <li className="flex min-w-0 items-center gap-1.5">
          <Icon name="person" size={18} className="shrink-0 text-on-surface-variant" />
          <span className="min-w-0 truncate">{order.customerName}</span>
          {!order.hasAccount && <span className="shrink-0 text-on-surface-variant">({tr("Client invité")})</span>}
        </li>
        <li>
          <a href={telHref(order.phone)} className="tabular inline-flex min-h-8 items-center gap-1.5 rounded-full font-semibold text-on-surface underline decoration-outline-variant underline-offset-4 hover:decoration-primary pointer-coarse:min-h-11">
            <Icon name="call" size={18} className="shrink-0" />
            {formatPhone(order.phone)}
            <span className="sr-only">{" "}{tr(": appeler le client")}</span>
          </a>
        </li>
      </ul>

      <div className="grid gap-3 @min-[27rem]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] @min-[27rem]:items-start">
        <section aria-label={tr("Détails de la commande")} className={card}>
          <h3 className="mb-1 text-label-lg font-semibold text-on-surface">{tr("Détails de la commande")}</h3>
          <ul className="divide-y divide-outline-variant/40">
            {order.lines.map((l, i) => (
              <li key={i} className="py-2">
                <p className="flex items-baseline gap-2 text-body-md text-on-surface">
                  <span className="tabular min-w-8 shrink-0 font-bold">{l.quantity} ×</span>
                  <span className="min-w-0 break-words">{l.name}</span>
                </p>
                {l.note && <p className="ms-10 mt-1.5 rounded-lg bg-secondary-container px-2.5 py-1 text-body-sm font-semibold text-on-secondary-fixed">« {l.note} »</p>}
              </li>
            ))}
          </ul>
        </section>

        <div className="grid gap-3">
          <section aria-label={tr("Livraison")} className={card}>
            <div className="flex items-start gap-2">
              <Icon name="location_on" size={20} className="mt-0.5 shrink-0 text-primary" />
              <div className="min-w-0">
                <h3 className="text-label-lg font-semibold text-on-surface">{tr("Livraison")}</h3>
                <p className="break-words text-body-sm text-on-surface">{[order.area, address].filter(Boolean).join(", ")}</p>
                <a
                  href={mapsLink(order)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-8 items-center gap-1 rounded-full text-label-md font-semibold text-on-surface underline decoration-outline-variant underline-offset-4 hover:decoration-primary pointer-coarse:min-h-11"
                >
                  <Icon name="directions" size={16} />
                  {tr("Ouvrir dans la carte")}
                </a>
              </div>
            </div>
            <p className="mt-2 flex items-start gap-1.5 border-t border-outline-variant/40 pt-2 text-body-sm text-on-surface">
              <Icon name="info" size={16} className={cn("mt-0.5 shrink-0", order.instructions ? "text-secondary" : "text-on-surface-variant")} />
              <span className={cn("min-w-0 break-words", !order.instructions && "text-on-surface-variant")}>{order.instructions || tr("Aucune note du client")}</span>
            </p>
          </section>

          <section aria-label={tr("Livreur")} className={card}>
            <h3 className="mb-1.5 text-label-lg font-semibold text-on-surface">{tr("Livreur")}</h3>
            <p className="flex min-h-10 items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-body-md">
              <Icon name={order.courier ? "two_wheeler" : "person"} size={20} className="shrink-0 text-on-surface-variant" />
              <span className={cn("min-w-0 truncate", order.courier ? "font-bold text-on-surface" : order.status === "prete" ? "font-bold text-error" : "text-on-surface-variant")}>
                {order.courier ? order.courier.displayName : order.status === "prete" ? tr("Pas de livreur : à assigner") : tr("Non assigné")}
              </span>
            </p>
          </section>
        </div>
      </div>

      <dl className={cn(card, "flex items-center justify-between gap-4")}>
        <dt className="text-body-md font-bold text-on-surface">
          {tr("Total à encaisser")}
          <span className="block text-body-sm font-normal text-on-surface-variant">{tr("Paiement en espèces.")}</span>
        </dt>
        <dd className="tabular whitespace-nowrap text-headline-sm font-bold text-on-surface">{fmt.price(order.total)}</dd>
      </dl>

      <Link href={`/admin/commandes/${encodeURIComponent(order.id)}`} className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-full px-1 text-label-md font-semibold text-on-surface underline decoration-outline-variant underline-offset-4 hover:decoration-primary">
        <Icon name="open_in_new" size={16} />
        {tr("Voir le détail")}
        <span className="sr-only">{" "}{tr("de la commande")}{" "}{order.id}</span>
      </Link>
    </div>
  );
}

function Fact({ label, icon, emphasis, muted, children }: { label: string; icon?: string; emphasis?: boolean; muted?: boolean; children: React.ReactNode }) {
  return (
    <div className="min-w-0 border-outline-variant px-4 py-3.5 max-lg:[&:nth-child(n+3)]:border-t sm:px-5">
      <dt className="text-body-sm text-on-surface-variant">{label}</dt>
      <dd className={cn("mt-0.5 flex items-center gap-1.5 font-bold", emphasis ? "tabular text-headline-sm text-on-surface" : cn("text-body-lg", muted ? "text-on-surface-variant" : "text-on-surface"))}>
        {icon && <Icon name={icon} size={20} className="shrink-0 text-on-surface-variant" />}
        <span className="min-w-0 truncate tabular">{children}</span>
      </dd>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-on-surface-variant">{label}</dt>
      <dd className="tabular whitespace-nowrap text-on-surface">{value}</dd>
    </div>
  );
}
