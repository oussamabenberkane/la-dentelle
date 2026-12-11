"use client";

import { useFormat, useT } from "@/lib/i18n/client";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { Btn } from "@/components/admin/ui/Btn";
import { StatusBadge } from "@/components/admin/ui/StatusBadge";
import { cn } from "@/lib/cn";
import type { BoardOrderDTO } from "@/lib/contracts/orders";
import type { AssignableCourierDTO } from "@/lib/server/orders/admin-queries";
import { OrderActions, type OpsViewer } from "./OrderActions";
import { ageLabel, formatAge, urgencyOf, type Urgency } from "./urgency";

const BAR: Record<Urgency, string> = {
  normal: "border-s-outline-variant",
  attention: "border-s-secondary",
  urgent: "border-s-error",
};

function AgeChip({ order, now, urgency }: { order: BoardOrderDTO; now: number; urgency: Urgency }) {
  const tr = useT();
  const tone =
    urgency === "urgent"
      ? "bg-error-container text-on-error-container"
      : urgency === "attention"
        ? "bg-secondary-container text-on-secondary-fixed"
        : "bg-surface-container-high text-on-surface-variant";
  return (
    <span
      className={cn("inline-flex min-h-7 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-label-lg font-bold tabular", tone)}
      title={ageLabel(order.createdAt, now)}
    >
      <Icon name={urgency === "urgent" ? "error" : "timer"} size={16} />
      <span suppressHydrationWarning>{formatAge(order.createdAt, now)}</span>
      {urgency !== "normal" && <span className="font-bold">{urgency === "urgent" ? tr("En retard") : tr("Attention")}</span>}
    </span>
  );
}

/**
 * One order on the board (docs/design/admin-ops.md §3). Readable at 1 m: the id and the age are the
 * two largest things; every state is icon + word, never colour alone.
 */
export function OrderCard({
  order,
  now,
  alerting,
  viewer,
  couriers,
  onChanged,
  onSettled,
  onAcknowledge,
}: {
  order: BoardOrderDTO;
  now: number;
  /** New and not yet acknowledged on this device: ring, flash, "Vu". */
  alerting: boolean;
  viewer: OpsViewer;
  couriers: readonly AssignableCourierDTO[];
  onChanged: (id: string, patch?: Partial<BoardOrderDTO>) => void;
  onSettled: (id: string) => void;
  onAcknowledge: (id: string) => void;
}) {
  const tr = useT();
  const fmt = useFormat();
  const urgency = urgencyOf(order.status, order.createdAt, now);
  const sees = (p: OpsViewer["permissions"][number]) => viewer.permissions.includes(p);
  const showCourier = sees("orders:assign") && ["confirmee", "preparation", "prete", "en_route"].includes(order.status);
  const titleId = `order-${order.id}`;

  return (
    <article
      aria-labelledby={titleId}
      data-order={order.id}
      className={cn(
        "flex min-w-0 flex-col rounded-xl border border-s-4 border-outline-variant/50 bg-surface-container-lowest",
        BAR[urgency],
        alerting && "ops-flash",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-4 pt-3">
        <h3 id={titleId} className="tabular text-headline-sm font-bold text-on-surface">
          {order.id}
        </h3>
        <AgeChip order={order} now={now} urgency={urgency} />
      </div>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 px-4 pt-1.5">
        <StatusBadge status={order.status} />
        <span className="text-body-sm font-bold text-on-surface">{order.area || order.street}</span>
        <span className="text-body-sm text-on-surface-variant">{order.hasAccount ? tr("Client avec compte") : tr("Client invité")}</span>
      </div>

      <ul className="mt-3 grid gap-1.5 border-t border-outline-variant/40 px-4 pt-3">
        {order.lines.map((l, i) => (
          <li key={i} className="text-body-md text-on-surface">
            <span className="flex items-baseline gap-2">
              <span className="tabular min-w-8 font-bold">{l.quantity} ×</span>
              <span className="min-w-0 break-words">{l.name}</span>
            </span>
            {l.note && <p className="ms-10 mt-0.5 border-s-2 border-secondary ps-2 text-body-sm font-bold text-on-secondary-fixed">« {l.note} »</p>}
          </li>
        ))}
      </ul>
      {order.instructions && (
        <p className="mx-4 mt-2.5 flex items-start gap-1.5 rounded-lg bg-surface-container-low px-2.5 py-1.5 text-body-sm text-on-surface">
          <Icon name="info" size={16} className="mt-0.5 shrink-0 text-secondary" />
          <span className="min-w-0 break-words">{order.instructions}</span>
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t border-outline-variant/40 px-4 pt-3">
        <span className="tabular whitespace-nowrap text-body-lg font-bold text-on-surface">
          {fmt.price(order.total)}
        </span>
        <span className="flex items-center gap-1 whitespace-nowrap text-body-sm font-bold text-on-surface">
          <Icon name="payments" size={16} className="text-on-surface-variant" />
          {tr("Espèces")}
        </span>
      </div>

      {showCourier && (
        <p className={cn("mx-4 mt-2.5 flex items-center gap-1.5 text-body-sm font-bold", order.courier ? "text-on-surface" : order.status === "prete" ? "text-error" : "text-on-surface-variant")}>
          <Icon name={order.courier ? "two_wheeler" : "person_add"} size={16} />
          {order.courier ? order.courier.displayName : order.status === "prete" ? tr("Pas de livreur : à assigner") : tr("Livreur non assigné")}
        </p>
      )}

      <div className="mt-3 flex flex-col gap-2 px-4 pb-3.5">
        {alerting && (
          <Btn variant="secondary" size="sm" icon="visibility" className="self-start pointer-coarse:min-h-11" onClick={() => onAcknowledge(order.id)}>
            {tr("Vu")}
          </Btn>
        )}
        <OrderActions order={order} viewer={viewer} couriers={couriers} onChanged={onChanged} onSettled={onSettled}>
          <Link href={`/admin/commandes/${encodeURIComponent(order.id)}`} className="inline-flex min-h-(--adm-ctl-h-sm) items-center gap-1 rounded-md px-1 text-label-md font-bold text-primary hover:underline pointer-coarse:min-h-11">
            {tr("Voir le détail")}
            <span className="sr-only">{" "}{tr("de la commande")}{" "}{order.id}</span>
          </Link>
        </OrderActions>
      </div>
    </article>
  );
}
