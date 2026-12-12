"use client";

import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { whatsappHref } from "@/lib/contracts/customers";
import { useT } from "@/lib/i18n/client";
import { btnClasses } from "./Btn";

/**
 * One-tap ways to reach someone: call, WhatsApp, email. `compact` renders icon-only buttons for table
 * rows (the name is in the accessible label); the default renders labelled buttons for a panel.
 * Only the channels the person has are shown.
 */
export function ContactActions({
  name,
  phone,
  email,
  whatsappText,
  compact,
  className,
}: {
  name: string;
  /** National number, 9 digits. */
  phone: string | null;
  email?: string | null;
  /** Message pre-filled in WhatsApp. */
  whatsappText?: string;
  compact?: boolean;
  className?: string;
}) {
  const tr = useT();
  const items = [
    phone && { key: "call", icon: "call", label: tr("Appeler"), href: `tel:+213${phone}`, external: false },
    phone && { key: "wa", icon: "chat", label: tr("WhatsApp"), href: whatsappHref(phone, whatsappText), external: true },
    email && { key: "mail", icon: "mail", label: tr("Écrire"), href: `mailto:${email}`, external: false },
  ].filter((i): i is { key: string; icon: string; label: string; href: string; external: boolean } => Boolean(i));

  if (items.length === 0) return null;
  return (
    <div className={cn("flex items-center", compact ? "flex-nowrap gap-0.5" : "flex-wrap gap-2", className)}>
      {items.map((i) => {
        const external = i.external ? { target: "_blank", rel: "noopener noreferrer" } : {};
        return compact ? (
          <a
            key={i.key}
            href={i.href}
            {...external}
            aria-label={`${i.label} ${name}`}
            title={i.label}
            className="inline-grid min-h-(--adm-ctl-h-sm) min-w-(--adm-ctl-h-sm) place-items-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-primary"
          >
            <Icon name={i.icon} size={20} />
          </a>
        ) : (
          <a key={i.key} href={i.href} {...external} aria-label={`${i.label} ${name}`} className={btnClasses({ variant: "secondary", size: "sm" })}>
            <Icon name={i.icon} size={16} />
            {i.label}
          </a>
        );
      })}
    </div>
  );
}
