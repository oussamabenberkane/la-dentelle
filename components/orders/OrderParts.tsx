"use client";

import Link from "next/link";
import Image from "next/image";
import { motion } from "motion/react";
import { useCallback, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { customerStepIndex, CUSTOMER_STEPS, isTerminalStatus, ORDER_STATUS_SHORT } from "@/lib/contracts/order-status";
import type { OrderDTO, OrderSummaryDTO } from "@/lib/contracts/orders";
import type { OrderStatus } from "@/lib/contracts/enums";
import { useFormat, useT } from "@/lib/i18n/client";
import { addToCart } from "@/lib/store/actions";
import { Icon } from "@/components/ui/Icon";
import { toast } from "@/components/ui/Toast";

let clock = 0;
const readClock = () => clock || (clock = Date.now());

/**
 * Current time, refreshed periodically. External-store based so prerendering never calls Date.now()
 * (server snapshot = 0); consumers only render time-dependent UI after hydration.
 */
export function useNow(intervalMs = 15_000) {
  const subscribe = useCallback(
    (notify: () => void) => {
      const t = setInterval(() => {
        clock = Date.now();
        notify();
      }, intervalMs);
      return () => clearInterval(t);
    },
    [intervalMs],
  );
  return useSyncExternalStore(subscribe, readClock, () => 0);
}

export const isActive = (o: Pick<OrderSummaryDTO, "status">) => !isTerminalStatus(o.status);

/** Puts an order's dishes back in the cart (only those still on the menu). */
export function reorder(order: Pick<OrderDTO, "id" | "lines">, available: ReadonlySet<string>) {
  let added = 0;
  for (const l of order.lines) {
    if (available.has(l.slug)) {
      addToCart(l.slug, l.quantity, l.size);
      added += l.quantity;
    }
  }
  toast({
    title: added ? "Commande ajoutée au panier" : "Ces plats ne sont plus à la carte.",
    icon: "sync",
    tone: added ? "success" : "error",
    action: added ? { label: "Panier", href: "/panier" } : undefined,
  });
}

const STATUS_STYLE: Record<OrderStatus, string> = {
  en_attente: "bg-surface-container-high text-on-surface-variant",
  confirmee: "bg-primary-fixed text-on-primary-fixed",
  preparation: "bg-secondary-fixed text-on-secondary-fixed-variant",
  prete: "bg-secondary-fixed text-on-secondary-fixed-variant",
  en_route: "bg-tertiary-fixed text-on-tertiary-fixed-variant",
  livree: "bg-surface-container-high text-on-surface-variant",
  refusee: "bg-error-container text-on-error-container",
  annulee: "bg-error-container text-on-error-container",
};
const STATUS_ICON: Record<OrderStatus, string> = {
  en_attente: "schedule",
  confirmee: "check_circle",
  preparation: "skillet",
  prete: "inventory_2",
  en_route: "two_wheeler",
  livree: "done_all",
  refusee: "block",
  annulee: "block",
};

export function StatusPill({ status, className }: { status: OrderStatus; className?: string }) {
  const t = useT();
  return (
    <span data-testid="order-status" className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider", STATUS_STYLE[status], className)}>
      <Icon name={STATUS_ICON[status]} size={13} /> {t(ORDER_STATUS_SHORT[status])}
    </span>
  );
}

/** Progress along the 5-step customer timeline, in %. Closed (refused/cancelled) orders show none. */
const progressOf = (status: OrderStatus) => {
  const i = customerStepIndex(status);
  return i < 0 ? 0 : Math.round(((i + 1) / CUSTOMER_STEPS.length) * 100);
};

const preview = (o: OrderSummaryDTO) => o.preview.map((p) => p.name).join(", ");
const trackHref = (o: Pick<OrderSummaryDTO, "id">) => `/suivi?id=${encodeURIComponent(o.id)}`;

/** The order in progress: status, progress bar, total. The whole card opens the tracking page. */
export function ActiveOrderCard({ order }: { order: OrderSummaryDTO }) {
  const { price } = useFormat();
  const pct = progressOf(order.status);
  return (
    <Link href={trackHref(order)} data-testid="active-order" className="block rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-4 transition-colors hover:border-outline">
      <div className="mb-3 flex items-center justify-between gap-3">
        <StatusPill status={order.status} />
        <span className="whitespace-nowrap text-[17px] font-bold text-primary">{price(order.total)}</span>
      </div>
      <p className="mb-3 truncate text-body-md text-on-surface">{preview(order)}</p>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-container-high">
        <motion.div className="h-full w-full rounded-full bg-primary" initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ width: `${pct}%` }} />
      </div>
    </Link>
  );
}

export function OrderHistoryRow({ order }: { order: OrderSummaryDTO }) {
  const t = useT();
  const { price, day } = useFormat();
  const first = order.preview[0];
  return (
    <li data-testid="history-order">
      <Link
        href={trackHref(order)}
        aria-label={t("Voir la commande {id}", { id: order.id })}
        className="flex items-center gap-3 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-3 transition-colors hover:border-outline"
      >
        <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface-container text-primary">
          {first?.image ? <Image src={first.image} alt="" fill sizes="56px" className="object-cover" /> : <Icon name="restaurant" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-label-lg text-on-surface">{preview(order)}</span>
          <span className="block text-body-sm text-on-surface-variant">{day(order.createdAt)}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="whitespace-nowrap text-label-lg font-bold text-primary">{price(order.total)}</span>
          <StatusPill status={order.status} />
        </span>
      </Link>
    </li>
  );
}
