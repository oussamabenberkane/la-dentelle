"use client";

import { useT } from "@/lib/i18n/client";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import type { OrderStatus } from "@/lib/contracts/order-status";
import { ORDER_STATUS_LABEL, ORDER_STATUS_SHORT } from "@/lib/contracts/order-status";

/**
 * Status-colour map for the 8 order statuses (docs/design/admin.md §3). Every status pairs a colour
 * with an icon AND a text label, so colour is never the only signal. ADMIN_OPS_UI reuses it.
 */
export const ORDER_STATUS_STYLE: Record<OrderStatus, { icon: string; className: string }> = {
  en_attente: { icon: "schedule", className: "bg-secondary-container text-on-secondary-fixed" },
  confirmee: { icon: "check", className: "bg-primary-fixed text-on-primary-fixed" },
  preparation: { icon: "skillet", className: "bg-tertiary-fixed text-tertiary" },
  prete: { icon: "room_service", className: "bg-primary-container text-on-primary" },
  en_route: { icon: "local_shipping", className: "bg-primary text-on-primary" },
  livree: { icon: "done_all", className: "bg-surface-container-high text-primary" },
  refusee: { icon: "block", className: "bg-error-container text-on-error-container" },
  annulee: { icon: "cancel", className: "border border-error bg-surface-container-lowest text-error" },
};

export function StatusBadge({ status, long, className }: { status: OrderStatus; long?: boolean; className?: string }) {
  const tr = useT();
  const s = ORDER_STATUS_STYLE[status];
  return (
    <span className={cn("inline-flex min-h-6 items-center gap-1 whitespace-nowrap rounded-full px-2 text-label-md font-bold", s.className, className)}>
      <Icon name={s.icon} size={14} />
      {tr(long ? ORDER_STATUS_LABEL[status] : ORDER_STATUS_SHORT[status])}
    </span>
  );
}

export type BadgeTone = "neutral" | "primary" | "attention" | "danger" | "culinary" | "success";

const TONE: Record<BadgeTone, string> = {
  neutral: "bg-surface-container-high text-on-surface-variant",
  primary: "bg-primary-fixed text-on-primary-fixed",
  success: "bg-primary-container text-on-primary",
  attention: "bg-secondary-container text-on-secondary-fixed",
  danger: "bg-error-container text-on-error-container",
  culinary: "bg-tertiary-fixed text-tertiary",
};

/** Small pill for non-order states (availability, role). Pair it with an icon or a clear word. */
export function Badge({ tone = "neutral", icon, children, className }: { tone?: BadgeTone; icon?: string; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex min-h-6 items-center gap-1 whitespace-nowrap rounded-full px-2 text-label-md font-bold", TONE[tone], className)}>
      {icon && <Icon name={icon} size={14} />}
      {children}
    </span>
  );
}
