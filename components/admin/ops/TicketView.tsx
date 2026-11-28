"use client";

import { Btn } from "@/components/admin/ui/Btn";
import { Panel } from "@/components/admin/ui/Layout";
import { formatDay, formatNumber, formatPhone, formatPrice, formatTime } from "@/lib/format";
import type { AdminOrderDetailDTO } from "@/lib/server/orders/admin-queries";
import { changeShort } from "./constants";
import "./ticket.css";

/**
 * The kitchen ticket. The handover code is not in `AdminOrderDetailDTO` and is never fetched here:
 * it cannot be printed by construction.
 */
export function Ticket({ order }: { order: AdminOrderDetailDTO }) {
  const commune = order.address.zoneName.split(" / ")[0];
  return (
    <div className="ops-ticket" data-testid="ticket">
      <div className="tk-center">
        <div className="tk-brand">LA DENTELLE</div>
        <div className="tk-small">Hydra, Alger</div>
      </div>
      <hr className="tk-rule" />
      <div className="tk-center">
        <div className="tk-id">{order.id}</div>
        <div className="tk-strong">Livraison</div>
        <div className="tk-small">
          Reçue le {formatDay(order.createdAt)} à {formatTime(order.createdAt)}
        </div>
        {order.etaAt && <div className="tk-strong">Prévue vers {formatTime(order.etaAt)}</div>}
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
        <span>Sous-total</span>
        <span>{formatNumber(order.subtotal)}</span>
      </div>
      <div className="tk-row">
        <span>Livraison</span>
        <span>{order.deliveryFee === 0 ? "Offerte" : formatNumber(order.deliveryFee)}</span>
      </div>
      {order.discount > 0 && (
        <div className="tk-row">
          <span>Réduction{order.promoCode ? ` (${order.promoCode})` : ""}</span>
          <span>-{formatNumber(order.discount)}</span>
        </div>
      )}
      <div className="tk-row tk-total">
        <span>Total</span>
        <span>{formatPrice(order.total)}</span>
      </div>
      <div className="tk-change">{changeShort(order.changePreference)}</div>
      <hr className="tk-rule" />
      <div className="tk-strong">{order.customerName}</div>
      <div className="tk-strong">{formatPhone(order.phone)}</div>
      <div>{commune}</div>
      <div>{order.address.street}</div>
      {order.address.building && <div>{order.address.building}</div>}
      {order.address.instructions && <div className="tk-strong">Instructions : {order.address.instructions}</div>}
      {order.courier && (
        <>
          <hr className="tk-rule" />
          <div>Livreur : {order.courier.displayName}</div>
        </>
      )}
      <hr className="tk-rule" />
      <div className="tk-center tk-small">Merci de votre confiance</div>
    </div>
  );
}

/** Screen wrapper: paper preview, print button and the printer settings that matter. */
export function TicketView({ order }: { order: AdminOrderDetailDTO }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[auto_minmax(0,24rem)] lg:items-start">
      <div className="overflow-x-auto rounded-xl bg-surface-container-high p-5">
        <div className="mx-auto w-fit">
          <Ticket order={order} />
        </div>
      </div>
      <Panel title="Impression">
        <Btn variant="primary" icon="print" className="min-h-12 w-full" onClick={() => window.print()}>
          Imprimer le ticket
        </Btn>
        <ul className="mt-3 grid list-disc gap-1.5 pl-5 text-body-sm text-on-surface-variant">
          <li>Choisissez l&apos;imprimante thermique 80 mm dans la fenêtre d&apos;impression.</li>
          <li>Papier 80 mm, marges « Aucune », échelle 100 %, en-têtes et pieds de page désactivés.</li>
          <li>Le code de remise n&apos;est jamais imprimé.</li>
        </ul>
      </Panel>
    </div>
  );
}
