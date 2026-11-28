"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { BtnAnchor, BtnLink } from "@/components/admin/ui/Btn";
import { PageHeader, Panel } from "@/components/admin/ui/Layout";
import { BackLink } from "@/components/admin/ui/States";
import { StatusBadge } from "@/components/admin/ui/StatusBadge";
import { cn } from "@/lib/cn";
import { isTerminalStatus, ORDER_STATUS_LABEL } from "@/lib/contracts/order-status";
import { formatDay, formatPhone, formatPrice, formatTime } from "@/lib/format";
import type { AdminOrderDetailDTO, AssignableCourierDTO } from "@/lib/server/orders/admin-queries";
import { changeLong, mapsLink, telHref } from "./constants";
import { OrderActions, type OpsViewer } from "./OrderActions";
import { useVisibleRefresh } from "./use-visible-refresh";

const when = (ts: number) => `${formatDay(ts)} à ${formatTime(ts)}`;

/** Full order for staff (docs/design/admin-ops.md §6). The handover code is not part of its data. */
export function OrderDetailView({ order, viewer, couriers }: { order: AdminOrderDetailDTO; viewer: OpsViewer; couriers: readonly AssignableCourierDTO[] }) {
  const router = useRouter();
  useVisibleRefresh(10_000);
  const can = (p: OpsViewer["permissions"][number]) => viewer.permissions.includes(p);
  const reason = order.refusalReason ?? order.cancelReason;
  const closed = order.status === "refusee" || order.status === "annulee";

  return (
    <>
      <PageHeader
        back={<BackLink href="/admin/commandes">Commandes</BackLink>}
        title={order.id}
        description={`Reçue le ${when(order.createdAt)}.${order.etaAt && !closed && order.status !== "livree" ? ` Livraison prévue vers ${formatTime(order.etaAt)}.` : ""}`}
        actions={
          <>
            <StatusBadge status={order.status} long className="min-h-8 px-3 text-label-lg" />
            <BtnLink href={`/admin/commandes/${order.id}/ticket`} variant="secondary" icon="print" target="_blank">
              Ticket
            </BtnLink>
          </>
        }
      />

      {closed && reason && (
        <p role="note" className="mb-4 flex items-start gap-2 rounded-xl bg-error-container px-4 py-3 text-body-md text-on-error-container">
          <Icon name={order.status === "refusee" ? "block" : "cancel"} size={20} className="mt-0.5 shrink-0" />
          <span>
            <strong>{order.status === "refusee" ? "Commande refusée" : "Commande annulée"}.</strong> Motif : {reason}
          </span>
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="order-2 grid min-w-0 content-start gap-4 lg:order-1">
          <Panel title="Articles" bodyClassName="p-0">
            <ul className="divide-y divide-outline-variant/40">
              {order.lines.map((l, i) => (
                <li key={i} className="flex items-start justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-body-md text-on-surface">
                      <span className="tabular mr-2 font-bold">{l.quantity} ×</span>
                      {l.name}
                    </p>
                    {l.note && <p className="mt-0.5 border-l-2 border-secondary pl-2 text-body-sm font-bold text-on-secondary-fixed">« {l.note} »</p>}
                    <p className="tabular text-body-sm text-on-surface-variant">{formatPrice(l.unitPrice)} l&apos;unité</p>
                  </div>
                  <span className="tabular whitespace-nowrap text-body-md font-bold text-on-surface">{formatPrice(l.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <dl className="grid gap-1.5 border-t border-outline-variant/50 px-4 py-3 text-body-md">
              <Row label="Sous-total" value={formatPrice(order.subtotal)} />
              <Row label="Livraison" value={order.deliveryFee === 0 ? "Offerte" : formatPrice(order.deliveryFee)} />
              {order.discount > 0 && <Row label={order.promoCode ? `Réduction (${order.promoCode})` : "Réduction"} value={`-${formatPrice(order.discount)}`} />}
              <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-outline-variant/50 pt-2">
                <dt className="text-label-lg font-bold text-on-surface">Total à encaisser</dt>
                <dd className="tabular whitespace-nowrap text-headline-sm font-bold text-primary">{formatPrice(order.total)}</dd>
              </div>
            </dl>
            <p className="flex items-center gap-2 border-t border-outline-variant/50 px-4 py-3 text-body-sm text-on-surface">
              <Icon name="payments" size={18} className="text-on-surface-variant" />
              Paiement en espèces. {changeLong(order.changePreference)}
            </p>
          </Panel>

          <Panel title="Historique">
            <ol className="grid gap-3">
              {order.events.map((e, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="tabular w-12 shrink-0 text-body-sm font-bold text-on-surface">{formatTime(e.at)}</span>
                  <div className="min-w-0 text-body-sm">
                    <p className="font-bold text-on-surface">
                      {ORDER_STATUS_LABEL[e.toStatus]} <span className="font-normal text-on-surface-variant">par {e.actor}</span>
                    </p>
                    <p className="text-on-surface-variant">{formatDay(e.at)}</p>
                    {e.reason && <p className="mt-0.5 text-on-surface">Motif : {e.reason}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <div className="order-1 grid min-w-0 content-start gap-4 lg:order-2">
          <Panel title="Actions">
            <OrderActions
              order={order}
              viewer={viewer}
              couriers={couriers}
              detail
              onChanged={() => router.refresh()}
            />
            {isTerminalStatus(order.status) ? (
              <p className="text-body-sm text-on-surface-variant">Cette commande est terminée : aucune action n&apos;est possible.</p>
            ) : (
              !can("orders:accept") && !can("orders:kitchen") && !can("orders:assign") && !can("orders:cancel") && <p className="text-body-sm text-on-surface-variant">Votre rôle ne permet aucune action sur cette commande.</p>
            )}
          </Panel>

          <Panel title="Client">
            <p className="text-body-md font-bold text-on-surface">{order.customerName}</p>
            <p className="text-body-sm text-on-surface-variant">{order.hasAccount ? "Client avec compte" : "Client invité"}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <BtnAnchor href={telHref(order.phone)} variant="secondary" icon="call" className="min-h-12 tabular">
                {formatPhone(order.phone)}
                <span className="sr-only"> : appeler le client</span>
              </BtnAnchor>
            </div>
            {order.email && <p className="mt-2 break-all text-body-sm text-on-surface-variant">{order.email}</p>}
          </Panel>

          <Panel title="Adresse de livraison">
            <p className="text-body-md font-bold text-on-surface">{order.address.zoneName}</p>
            {order.address.label && <p className="text-body-sm text-on-surface-variant">{order.address.label}</p>}
            <p className="mt-1 text-body-md text-on-surface">{order.address.street}</p>
            {order.address.building && <p className="text-body-md text-on-surface">{order.address.building}</p>}
            {order.address.instructions && (
              <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-surface-container-low px-2.5 py-1.5 text-body-sm text-on-surface">
                <Icon name="info" size={16} className="mt-0.5 shrink-0 text-secondary" />
                {order.address.instructions}
              </p>
            )}
            <BtnAnchor href={mapsLink({ street: order.address.street, zoneName: order.address.zoneName })} target="_blank" rel="noopener noreferrer" variant="ghost" size="sm" icon="directions" className="mt-2 -ml-2">
              Ouvrir dans la carte
            </BtnAnchor>
          </Panel>

          {can("orders:assign") && (
            <Panel title="Livreur">
              <p className={cn("flex items-center gap-2 text-body-md font-bold", order.courier ? "text-on-surface" : "text-on-surface-variant")}>
                <Icon name={order.courier ? "two_wheeler" : "person_add"} size={20} />
                {order.courier ? order.courier.displayName : "Aucun livreur assigné"}
              </p>
            </Panel>
          )}
        </div>
      </div>
    </>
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
