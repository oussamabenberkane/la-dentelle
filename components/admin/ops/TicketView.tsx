"use client";

import { useFormat, useT } from "@/lib/i18n/client";
import { Btn } from "@/components/admin/ui/Btn";
import { Panel } from "@/components/admin/ui/Layout";
import { formatNumber, formatPhone, formatTime } from "@/lib/format";
import type { AdminOrderDetailDTO } from "@/lib/server/orders/admin-queries";
import "./ticket.css";

/**
 * The kitchen ticket. The handover code is not in `AdminOrderDetailDTO` and is never fetched here:
 * it cannot be printed by construction.
 */
export function Ticket({ order }: { order: AdminOrderDetailDTO }) {
  const tr = useT();
  const fmt = useFormat();
  const area = order.address.area;
  return (
    <div className="ops-ticket" data-testid="ticket">
      <div className="tk-center">
        <div className="tk-brand">{tr("LA DENTELLE")}</div>
        <div className="tk-small">{tr("Edimco, Béjaïa")}</div>
      </div>
      <hr className="tk-rule" />
      <div className="tk-center">
        <div className="tk-id">{order.id}</div>
        <div className="tk-strong">{tr("Livraison")}</div>
        <div className="tk-small">
          {tr("Reçue le")}{" "}{fmt.day(order.createdAt)} à {formatTime(order.createdAt)}
        </div>
        {order.etaAt && <div className="tk-strong">{tr("Prévue vers")}{" "}{formatTime(order.etaAt)}</div>}
      </div>
      <hr className="tk-rule" />
      {order.lines.map((l, i) => (
        <div key={i}>
          <div className="tk-row">
            <span>
              <span className="tk-qty">{l.quantity} ×</span>
              {l.name}
            </span>
            <span>{formatNumber(l.lineTotal)}</span>
          </div>
          {l.note && <div className="tk-note">« {l.note} »</div>}
        </div>
      ))}
      <hr className="tk-rule" />
      <div className="tk-row">
        <span>{tr("Sous-total")}</span>
        <span>{formatNumber(order.subtotal)}</span>
      </div>
      <div className="tk-row">
        <span>{tr("Livraison")}</span>
        <span>{order.deliveryFee === 0 ? tr("Offerte") : formatNumber(order.deliveryFee)}</span>
      </div>
      {order.discount > 0 && (
        <div className="tk-row">
          <span>{tr("Réduction")}</span>
          <span>-{formatNumber(order.discount)}</span>
        </div>
      )}
      <div className="tk-row tk-total">
        <span>{tr("Total")}</span>
        <span>{fmt.price(order.total)}</span>
      </div>
      <div className="tk-change">{tr("Espèces")}</div>
      <hr className="tk-rule" />
      <div className="tk-strong">{order.customerName}</div>
      <div className="tk-strong">{formatPhone(order.phone)}</div>
      {area && <div>{area}</div>}
      <div>{order.address.street}</div>
      {order.address.building && <div>{order.address.building}</div>}
      {order.address.instructions && <div className="tk-strong">{tr("Instructions :")}{" "}{order.address.instructions}</div>}
      {order.courier && (
        <>
          <hr className="tk-rule" />
          <div>{tr("Livreur :")}{" "}{order.courier.displayName}</div>
        </>
      )}
      <hr className="tk-rule" />
      <div className="tk-center tk-small">{tr("Merci de votre confiance")}</div>
    </div>
  );
}

/** Screen wrapper: paper preview, print button and the printer settings that matter. */
export function TicketView({ order }: { order: AdminOrderDetailDTO }) {
  const tr = useT();
  return (
    <div className="grid gap-4 lg:grid-cols-[auto_minmax(0,24rem)] lg:items-start">
      <div className="overflow-x-hidden rounded-(--adm-radius-panel) bg-surface-container-high p-2 min-[400px]:p-5">
        <div className="mx-auto w-fit">
          <Ticket order={order} />
        </div>
      </div>
      <Panel title={tr("Impression")}>
        <Btn variant="primary" icon="print" className="min-h-12 w-full" onClick={() => window.print()}>
          {tr("Imprimer le ticket")}
        </Btn>
        <ul className="mt-3 grid list-disc gap-1.5 ps-5 text-body-sm text-on-surface-variant">
          <li>{tr("Choisissez l'imprimante thermique 80 mm dans la fenêtre d'impression.")}</li>
          <li>{tr("Papier 80 mm, marges « Aucune », échelle 100 %, en-têtes et pieds de page désactivés.")}</li>
          <li>{tr("Le code de remise n'est jamais imprimé.")}</li>
        </ul>
      </Panel>
    </div>
  );
}
