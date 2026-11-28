"use client";

import Link from "next/link";
import Image from "next/image";
import { motion } from "motion/react";
import { useCallback, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { customerStepIndex, CUSTOMER_STEPS, isTerminalStatus, ORDER_STATUS_LABEL, ORDER_STATUS_SHORT } from "@/lib/contracts/order-status";
import type { OrderDTO, OrderSummaryDTO } from "@/lib/contracts/orders";
import type { OrderStatus } from "@/lib/contracts/enums";
import { formatDay, formatPrice } from "@/lib/format";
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
      addToCart(l.slug, l.quantity);
      added += l.quantity;
    }
  }
  toast({
    title: added ? "Commande ajoutée au panier" : "Plats indisponibles",
    description: added ? `${added} article${added > 1 ? "s" : ""} de ${order.id}` : "Ces plats ne sont plus à la carte.",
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
  return (
    <span data-testid="order-status" className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider", STATUS_STYLE[status], className)}>
      <Icon name={STATUS_ICON[status]} size={13} /> {ORDER_STATUS_SHORT[status]}
    </span>
  );
}

/** Progress along the 5-step customer timeline, in %. Closed (refused/cancelled) orders show none. */
const progressOf = (status: OrderStatus) => {
  const i = customerStepIndex(status);
  return i < 0 ? 0 : Math.round(((i + 1) / CUSTOMER_STEPS.length) * 100);
};

const preview = (o: OrderSummaryDTO) => o.preview.map((p) => p.name).join(" • ");
const trackHref = (o: Pick<OrderSummaryDTO, "id">) => `/suivi?id=${encodeURIComponent(o.id)}`;

/** "Commande en Cours" card (orders-desktop) — light variant. */
export function ActiveOrderCard({ order }: { order: OrderSummaryDTO }) {
  const pct = progressOf(order.status);
  return (
    <div className="rounded-2xl bg-surface-container-lowest p-5 shadow-card md:p-6" data-testid="active-order">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-label-lg text-on-surface">Commande #{order.id}</span>
          <StatusPill status={order.status} />
        </div>
        <span className="text-headline-sm font-semibold text-primary">{formatPrice(order.total)}</span>
      </div>
      <div className="mb-1.5 flex justify-between text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
        <span>Cuisines d&apos;Hydra</span>
        <span>En route ({order.zoneName.split(" / ")[0]})</span>
        <span>Dégustation</span>
      </div>
      <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-surface-container-high">
        <motion.div className="h-full w-full rounded-full bg-primary" initial={{ x: "-100%" }} animate={{ x: `${pct - 100}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
      </div>
      <div className="mb-5 flex items-center justify-between gap-4 rounded-xl bg-surface-container-low p-4">
        <div className="min-w-0">
          <p className="truncate text-label-md text-on-surface">{preview(order)}</p>
          <p className="text-body-sm text-on-surface-variant">{ORDER_STATUS_LABEL[order.status]}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-body-sm text-on-surface-variant">Livraison : {order.zoneName.split(" / ")[0]}</span>
        <Link href={trackHref(order)} className="flex min-h-10 items-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-label-md font-bold text-on-primary transition-colors hover:bg-primary-container">
          <Icon name="near_me" size={17} /> Suivre ma commande
        </Link>
      </div>
    </div>
  );
}

/** Dark "En cours d'acheminement" card (profile-mobile). */
export function ActiveOrderHero({ order }: { order: OrderSummaryDTO }) {
  const pct = progressOf(order.status);
  return (
    <Link href={trackHref(order)} data-testid="active-order" className="relative block overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-primary-container p-5 text-on-primary shadow-float">
      <span aria-hidden className="absolute -bottom-16 -right-10 size-48 rounded-full bg-white/5" />
      <div className="relative flex items-start justify-between gap-3">
        <span className="flex items-center gap-2 text-label-sm uppercase tracking-wider">
          <span className="size-2.5 rounded-full bg-secondary-container" /> {ORDER_STATUS_LABEL[order.status]}
        </span>
      </div>
      <div className="relative mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-headline-sm font-bold">#{order.id}</p>
          <p className="truncate text-body-sm text-primary-fixed-dim">{order.preview.map((p) => p.name).join(" & ")}</p>
        </div>
        <p className="whitespace-nowrap text-headline-sm font-bold text-secondary-container">{formatPrice(order.total)}</p>
      </div>
      <div className="relative mt-5 h-1.5 overflow-hidden rounded-full bg-white/15">
        <motion.div className="h-full w-full rounded-full bg-secondary-container" initial={{ x: "-100%" }} animate={{ x: `${pct - 100}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
      </div>
      <div className="relative mt-4 flex items-center justify-between text-body-sm">
        <span className="flex items-center gap-2 text-primary-fixed">
          <Icon name="two_wheeler" size={18} /> Livraison vers {order.zoneName.split(" / ")[0]}
        </span>
        <span className="flex items-center gap-0.5 font-bold text-secondary-container">
          Suivre <Icon name="chevron_right" size={18} />
        </span>
      </div>
    </Link>
  );
}

export function OrderHistoryRow({ order }: { order: OrderSummaryDTO }) {
  const done = order.status === "livree";
  const closed = order.status === "refusee" || order.status === "annulee";
  const first = order.preview[0];
  return (
    <li data-testid="history-order" className="flex flex-col gap-4 rounded-2xl bg-surface-container-lowest p-4 shadow-card sm:flex-row sm:items-center md:p-5">
      <span className="relative hidden size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface-container-low text-primary sm:grid">
        {first?.image ? <Image src={first.image} alt="" fill sizes="48px" className="object-cover" /> : <Icon name="restaurant" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <span className="text-label-lg font-bold text-on-surface">#{order.id}</span>
          {done ? (
            <span className="rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-bold tracking-wide text-on-surface-variant">Livrée le {formatDay(order.createdAt)}</span>
          ) : (
            <StatusPill status={order.status} />
          )}
        </div>
        <p className="line-clamp-2 text-body-sm text-on-surface-variant">{preview(order)}</p>
        <p className="mt-1 text-label-sm uppercase tracking-wide text-secondary">
          {order.itemCount} article{order.itemCount > 1 ? "s" : ""} · {closed ? "Non débitée" : `Espèces · ${formatPrice(order.total)}`}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Link
          href={trackHref(order)}
          aria-label={`${isActive(order) ? "Suivre" : "Détail de"} la commande ${order.id}`}
          className="flex h-10 items-center gap-1.5 rounded-lg bg-surface-container-low px-3 text-label-md text-primary hover:bg-surface-container"
        >
          <Icon name={isActive(order) ? "near_me" : "description"} size={17} />
          {isActive(order) ? "Suivre" : "Détail"}
        </Link>
      </div>
    </li>
  );
}
