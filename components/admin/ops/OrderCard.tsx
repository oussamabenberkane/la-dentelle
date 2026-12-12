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
export function AgeChip({
  order,
  now,
  urgency,
  large,
  quiet,
  fluid,
}: {
  order: BoardOrderDTO;
  now: number;
  urgency: Urgency;
  large?: boolean;
  quiet?: boolean;
  /** One line (age + word) on phones, the large two-line chip from `md` up (tablet read at arm's length). */
  fluid?: boolean;
}) {
  const tr = useT();
  const tone =
    urgency === "urgent"
      ? "bg-error-container text-on-error-container"
      : urgency === "attention"
        ? "bg-secondary-container text-on-secondary-fixed"
        : "bg-transparent text-on-surface";
  const word = urgency === "urgent" ? tr("En retard") : urgency === "attention" ? tr("Attention") : null;
  if (fluid) {
    return (
      <span
        className={cn(
          "inline-flex min-h-7 items-center justify-center gap-x-1.5 whitespace-nowrap rounded-full font-bold tabular md:min-h-9 md:flex-col md:items-end md:gap-0 md:rounded-2xl md:px-2.5 md:py-0.5",
          urgency === "normal" ? "px-0" : "px-2.5",
          tone,
        )}
        title={ageLabel(order.createdAt, now)}
      >
        <span className="inline-flex items-center gap-1 text-label-lg md:text-body-lg">
          <Icon name={urgency === "urgent" ? "error" : "timer"} size={18} />
          <span suppressHydrationWarning>{formatAge(order.createdAt, now)}</span>
        </span>
        {word && <span className="text-label-md leading-tight">{word}</span>}
      </span>
    );
  }
  return (
    <span
      className={cn("inline-flex flex-col items-end whitespace-nowrap font-bold tabular", quiet ? "min-h-7 justify-center rounded-full px-2.5" : large ? "min-h-9 justify-center rounded-2xl px-2.5 py-0.5" : "min-h-7 justify-center rounded-full px-2", tone)}
      title={ageLabel(order.createdAt, now)}
    >
      <span className={cn("inline-flex items-center gap-1", quiet ? "text-body-md" : large ? "text-body-lg" : "text-label-md")}>
        <Icon name={urgency === "urgent" ? "error" : "timer"} size={quiet ? 18 : large ? 20 : 16} />
        <span suppressHydrationWarning>{formatAge(order.createdAt, now)}</span>
        {word && !large && !quiet && <span>{word}</span>}
      </span>
      {word && large && !quiet && <span className="text-label-md leading-tight">{word}</span>}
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
  onSelect,
  onKeyDown,
}: {
  order: BoardOrderDTO;
  now: number;
  alerting: boolean;
  selected: boolean;
  /** The one row in the tab order. */
  tabStop: boolean;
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
        <span className="tabular block whitespace-nowrap text-body-md font-bold text-on-surface">{order.id}</span>
        <span className="block max-w-32 truncate text-body-sm text-on-surface-variant min-[90rem]:hidden">{order.customerName}</span>
      </td>
      <td className={cn(cell, "hidden min-[90rem]:table-cell")}>
        <span className="block max-w-40 truncate text-body-md text-on-surface">{order.customerName}</span>
      </td>
      <td className={cn(cell, "tabular hidden whitespace-nowrap text-end text-body-md font-bold text-on-surface xl:table-cell")}>{fmt.price(order.total)}</td>
      <td className={cn(cell, "ps-3")}>
        <StatusBadge status={order.status} className="min-h-7 px-2.5 text-label-lg" />
      </td>
      <td className={cn(cell, "pe-3 text-end")}>
        <AgeChip order={order} now={now} urgency={urgency} quiet />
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
        className="relative grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-lowest py-2.5 pe-3 ps-4 text-start touch-manipulation hover:bg-surface-container-low active:bg-surface-container-low"
      >
        <span aria-hidden className={cn("absolute inset-y-0 start-0 w-1", BAR[urgency])} />
        <span className="tabular whitespace-nowrap text-body-lg font-bold text-on-surface">{order.id}</span>
        <span className="justify-self-end">
          <AgeChip order={order} now={now} urgency={urgency} fluid />
        </span>
        <span className="truncate text-body-md text-on-surface">{order.customerName}</span>
        <span className="flex items-center justify-self-end gap-2.5">
          <span className="tabular whitespace-nowrap text-body-md font-bold text-on-surface">
            {fmt.price(order.total)}
            <span className="sr-only">{" "}{tr("Espèces")}</span>
          </span>
          <StatusBadge status={order.status} className="min-h-7 px-2.5 text-label-md sm:text-label-lg" />
        </span>
      </button>
    </li>
  );
}
