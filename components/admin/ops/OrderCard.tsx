"use client";

import type { KeyboardEvent } from "react";
import { useFormat, useT } from "@/lib/i18n/client";
import { Icon } from "@/components/ui/Icon";
import { StatusBadge } from "@/components/admin/ui/StatusBadge";
import { cn } from "@/lib/cn";
import type { BoardOrderDTO } from "@/lib/contracts/orders";
import { ageLabel, formatAge, urgencyOf, type Urgency } from "./urgency";

const BAR: Record<Urgency, string> = {
  normal: "bg-transparent",
  attention: "bg-secondary",
  urgent: "bg-error",
};

/** Age with an icon and, when late, a word: urgency is never colour alone. Read at 1 m, so it is large. */
export function AgeChip({ order, now, urgency, large }: { order: BoardOrderDTO; now: number; urgency: Urgency; large?: boolean }) {
  const tr = useT();
  const tone =
    urgency === "urgent"
      ? "bg-error-container text-on-error-container"
      : urgency === "attention"
        ? "bg-secondary-container text-on-secondary-fixed"
        : "bg-transparent text-on-surface";
  const word = urgency === "urgent" ? tr("En retard") : urgency === "attention" ? tr("Attention") : null;
  return (
    <span
      className={cn("inline-flex flex-col items-end whitespace-nowrap font-bold tabular", large ? "min-h-9 justify-center rounded-2xl px-2.5 py-0.5" : "min-h-7 justify-center rounded-full px-2", tone)}
      title={ageLabel(order.createdAt, now)}
    >
      <span className={cn("inline-flex items-center gap-1", large ? "text-body-lg" : "text-label-md")}>
        <Icon name={urgency === "urgent" ? "error" : "timer"} size={large ? 20 : 16} />
        <span suppressHydrationWarning>{formatAge(order.createdAt, now)}</span>
        {word && !large && <span>{word}</span>}
      </span>
      {word && large && <span className="text-label-md leading-tight">{word}</span>}
    </span>
  );
}

function CourierCell({ order }: { order: BoardOrderDTO }) {
  const tr = useT();
  if (!["confirmee", "preparation", "prete", "en_route"].includes(order.status)) return <span className="text-on-surface-variant">–</span>;
  const missing = !order.courier;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-body-sm font-bold", missing ? (order.status === "prete" ? "text-error" : "text-on-surface-variant") : "text-on-surface")}>
      <Icon name={missing ? "person_add" : "two_wheeler"} size={16} className="shrink-0" />
      <span className="min-w-0 truncate">{order.courier ? order.courier.displayName : order.status === "prete" ? tr("À assigner") : tr("Non assigné")}</span>
    </span>
  );
}

/**
 * One order as a table row (docs/design/admin-ops.md §2). The whole row selects the order for the side panel;
 * roving tabindex + arrows move through the rows. Id and age are the largest things in the row.
 * Below 1440 px the client sits under the id; below `xl` the total moves to the panel, to fit next to the panel at 1024 px.
 * Columns follow the reference: N°, Client, Total, Statut, (Livreur), Délai.
 */
export function OrderRow({
  order,
  now,
  alerting,
  selected,
  tabStop,
  showCourier,
  onSelect,
  onKeyDown,
}: {
  order: BoardOrderDTO;
  now: number;
  alerting: boolean;
  selected: boolean;
  /** The one row in the tab order. */
  tabStop: boolean;
  showCourier: boolean;
  onSelect: (id: string) => void;
  onKeyDown: (e: KeyboardEvent<HTMLTableRowElement>, id: string) => void;
}) {
  const fmt = useFormat();
  const urgency = urgencyOf(order.status, order.createdAt, now);
  const cell = "px-2 py-2 align-middle";
  return (
    <tr
      role="row"
      data-order={order.id}
      aria-selected={selected}
      tabIndex={tabStop ? 0 : -1}
      onClick={() => onSelect(order.id)}
      onKeyDown={(e) => onKeyDown(e, order.id)}
      className={cn(
        "h-(--adm-row-h) cursor-pointer touch-manipulation outline-offset-[-2px] focus-visible:outline-2 focus-visible:outline-primary",
        "[&>td:first-child]:rounded-s-xl [&>td:last-child]:rounded-e-xl",
        selected ? "[&>td]:bg-primary-fixed/50" : "hover:[&>td]:bg-surface-container-low/70",
        alerting && "ops-row-flash",
      )}
    >
      <td className={cn(cell, "relative ps-4")}>
        <span aria-hidden className={cn("absolute inset-y-2 start-0 w-1 rounded-full", urgency !== "normal" ? BAR[urgency] : selected ? "bg-primary-container" : BAR.normal)} />
        <span className="tabular block whitespace-nowrap text-body-lg font-bold text-on-surface">{order.id}</span>
        <span className="block max-w-32 truncate text-body-sm text-on-surface-variant min-[90rem]:hidden">{order.customerName}</span>
      </td>
      <td className={cn(cell, "hidden min-[90rem]:table-cell")}>
        <span className="block max-w-36 truncate text-body-md font-bold text-on-surface">{order.customerName}</span>
      </td>
      <td className={cn(cell, "tabular hidden whitespace-nowrap text-end text-body-md font-bold text-on-surface xl:table-cell")}>{fmt.price(order.total)}</td>
      <td className={cn(cell, "ps-3")}>
        <StatusBadge status={order.status} className="min-h-7 px-2.5 text-label-lg" />
      </td>
      {showCourier && (
        <td className={cn(cell, "hidden min-[100rem]:table-cell")}>
          <CourierCell order={order} />
        </td>
      )}
      <td className={cn(cell, "pe-3 text-end")}>
        <AgeChip order={order} now={now} urgency={urgency} large />
      </td>
    </tr>
  );
}

/** Below `lg`: the same order as a tappable row. Tapping opens the detail as a sheet. */
export function OrderListItem({ order, now, alerting, onOpen }: { order: BoardOrderDTO; now: number; alerting: boolean; onOpen: (id: string) => void }) {
  const tr = useT();
  const fmt = useFormat();
  const urgency = urgencyOf(order.status, order.createdAt, now);
  return (
    <li className={cn("rounded-xl", alerting && "ops-flash")}>
      <button
        type="button"
        data-order={order.id}
        aria-haspopup="dialog"
        onClick={() => onOpen(order.id)}
        className="relative flex min-h-18 w-full items-center justify-between gap-3 overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-lowest py-2.5 pe-3.5 ps-4 text-start touch-manipulation hover:bg-surface-container-low"
      >
        <span aria-hidden className={cn("absolute inset-y-0 start-0 w-1", BAR[urgency])} />
        <span className="min-w-0">
          <span className="tabular block text-body-lg font-bold text-on-surface">{order.id}</span>
          <span className="block truncate text-body-md text-on-surface">{order.customerName}</span>
          <span className="tabular block whitespace-nowrap text-body-sm text-on-surface-variant">
            {fmt.price(order.total)}
            <span className="sr-only">{" "}{tr("Espèces")}</span>
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1.5">
          <AgeChip order={order} now={now} urgency={urgency} large />
          <StatusBadge status={order.status} className="min-h-7 px-2.5 text-label-lg" />
        </span>
      </button>
    </li>
  );
}
