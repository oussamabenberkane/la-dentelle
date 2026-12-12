"use client";

import { useFormat, useT } from "@/lib/i18n/client";
import Link from "next/link";
import { useId, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Btn } from "@/components/admin/ui/Btn";
import { StatusBadge } from "@/components/admin/ui/StatusBadge";
import { cn } from "@/lib/cn";
import type { BoardOrderDTO } from "@/lib/contracts/orders";
import { formatPhone } from "@/lib/format";
import type { AssignableCourierDTO } from "@/lib/server/orders/admin-queries";
import { telHref } from "./constants";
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
      className={cn("inline-flex min-h-7 items-center gap-1 whitespace-nowrap rounded-full px-2 text-label-md font-bold tabular", tone)}
      title={ageLabel(order.createdAt, now)}
    >
      <Icon name={urgency === "urgent" ? "error" : "timer"} size={16} />
      <span suppressHydrationWarning>{formatAge(order.createdAt, now)}</span>
      {urgency !== "normal" && <span className="font-bold">{urgency === "urgent" ? tr("En retard") : tr("Attention")}</span>}
    </span>
  );
}

const SUMMARY_LINES = 3;

/**
 * One order on the board (docs/design/admin-ops.md §3, refined 2026-12-12). Compact by default: id and age
 * (the two things read at 1 m), where, a three-line summary, the total and the one action that moves the order
 * on. "Détails" opens the rest in place. Every state is icon + word, never colour alone.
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
  const [open, setOpen] = useState(false);
  const urgency = urgencyOf(order.status, order.createdAt, now);
  const sees = (p: OpsViewer["permissions"][number]) => viewer.permissions.includes(p);
  const showCourier = sees("orders:assign") && ["confirmee", "preparation", "prete", "en_route"].includes(order.status);
  const titleId = `order-${order.id}`;
  const moreId = useId();
  const shown = open ? order.lines : order.lines.slice(0, SUMMARY_LINES);
  const hidden = order.lines.length - shown.length;
  const hasRemark = order.lines.some((l) => l.note) || Boolean(order.instructions);
  const place = [order.street, order.building].filter(Boolean).join(", ");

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
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3.5 pt-3">
        <h3 id={titleId} className="tabular text-headline-sm font-bold leading-tight text-on-surface">
          {order.id}
        </h3>
        <AgeChip order={order} now={now} urgency={urgency} />
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3.5 pt-1.5">
        <StatusBadge status={order.status} />
        <span className="min-w-0 truncate text-body-sm font-bold text-on-surface">{order.area || order.street}</span>
      </div>

      <ul className="mt-2.5 grid gap-1 border-t border-outline-variant/40 px-3.5 pt-2.5">
        {shown.map((l, i) => (
          <li key={i} className="min-w-0 text-body-md text-on-surface">
            <span className="flex items-baseline gap-1.5">
              <span className="tabular min-w-7 shrink-0 font-bold">{l.quantity} ×</span>
              <span className={cn("min-w-0", open ? "break-words" : "line-clamp-2 break-words")}>{l.name}</span>
            </span>
            {open && l.note && <p className="ms-8 mt-0.5 border-s-2 border-secondary ps-2 text-body-sm font-bold text-on-secondary-fixed">« {l.note} »</p>}
          </li>
        ))}
        {hidden > 0 && <li className="text-body-sm text-on-surface-variant">{tr("+ {hidden} autres articles", { hidden })}</li>}
      </ul>
      {!open && hasRemark && (
        <p className="mx-3.5 mt-2 flex items-center gap-1.5 text-body-sm font-bold text-on-secondary-fixed">
          <Icon name="info" size={16} className="shrink-0 text-secondary" />
          {tr("Remarque du client")}
        </p>
      )}

      {open && (
        <div id={moreId} className="mx-3.5 mt-2.5 grid gap-2 border-t border-outline-variant/40 pt-2.5">
          {order.instructions && (
            <p className="flex items-start gap-1.5 rounded-lg bg-surface-container-low px-2.5 py-1.5 text-body-sm text-on-surface">
              <Icon name="info" size={16} className="mt-0.5 shrink-0 text-secondary" />
              <span className="min-w-0 break-words">{order.instructions}</span>
            </p>
          )}
          <div className="text-body-sm">
            <p className="font-bold text-on-surface">{order.customerName}</p>
            <p className="text-on-surface-variant">{order.hasAccount ? tr("Client avec compte") : tr("Client invité")}</p>
            {place && <p className="mt-0.5 break-words text-on-surface-variant">{place}</p>}
          </div>
          <a
            href={telHref(order.phone)}
            className="tabular inline-flex min-h-11 w-fit items-center gap-1.5 rounded-lg border border-outline-variant px-3 text-label-lg font-bold text-primary hover:bg-surface-container-low"
          >
            <Icon name="call" size={18} />
            {formatPhone(order.phone)}
            <span className="sr-only">{" "}{tr(": appeler le client")}</span>
          </a>
          <Link
            href={`/admin/commandes/${encodeURIComponent(order.id)}`}
            className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-md px-1 text-label-md font-bold text-primary hover:underline"
          >
            <Icon name="open_in_new" size={16} />
            {tr("Voir le détail")}
            <span className="sr-only">{" "}{tr("de la commande")}{" "}{order.id}</span>
          </Link>
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t border-outline-variant/40 px-3.5 pt-2.5">
        <span className="tabular whitespace-nowrap text-body-lg font-bold text-on-surface">{fmt.price(order.total)}</span>
        <span className="flex items-center gap-1 whitespace-nowrap text-body-sm font-bold text-on-surface">
          <Icon name="payments" size={16} className="text-on-surface-variant" />
          {tr("Espèces")}
        </span>
      </div>

      {showCourier && (
        <p className={cn("mx-3.5 mt-2 flex items-center gap-1.5 text-body-sm font-bold", order.courier ? "text-on-surface" : order.status === "prete" ? "text-error" : "text-on-surface-variant")}>
          <Icon name={order.courier ? "two_wheeler" : "person_add"} size={16} className="shrink-0" />
          <span className="min-w-0 truncate">
            {order.courier ? order.courier.displayName : order.status === "prete" ? tr("Pas de livreur : à assigner") : tr("Livreur non assigné")}
          </span>
        </p>
      )}

      <div className="mt-2.5 flex flex-col gap-2 px-3.5 pb-3">
        {alerting && (
          <Btn variant="secondary" size="sm" icon="visibility" className="self-start pointer-coarse:min-h-11" onClick={() => onAcknowledge(order.id)}>
            {tr("Vu")}
          </Btn>
        )}
        <OrderActions order={order} viewer={viewer} couriers={couriers} onChanged={onChanged} onSettled={onSettled}>
          <span className="flex items-center">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={open ? moreId : undefined}
              onClick={() => setOpen((v) => !v)}
              className="inline-flex min-h-(--adm-ctl-h-sm) items-center gap-0.5 rounded-md ps-1 pe-1.5 text-label-md font-bold text-primary hover:bg-primary-container/8 touch-manipulation pointer-coarse:min-h-11"
            >
              {open ? tr("Réduire") : tr("Détails")}
              <Icon name={open ? "expand_less" : "expand_more"} size={18} />
              <span className="sr-only">{" "}{tr("de la commande")}{" "}{order.id}</span>
            </button>
          </span>
        </OrderActions>
      </div>
    </article>
  );
}
