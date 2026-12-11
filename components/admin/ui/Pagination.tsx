"use client";

import { useT } from "@/lib/i18n/client";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";

/** Server-driven pagination: previous / next links that keep the other search params. */
export function PageLinks({ page, pageSize, total, basePath, params = {} }: { page: number; pageSize: number; total: number; basePath: string; params?: Record<string, string | undefined> }) {
  const tr = useT();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    if (p > 1) q.set("page", String(p));
    return q.size ? `${basePath}?${q}` : basePath;
  };
  const link = "inline-flex min-h-(--adm-ctl-h-sm) items-center gap-1 rounded-lg border border-outline-variant px-2.5 text-label-md font-bold text-primary hover:bg-surface-container-low";
  const off = "pointer-events-none opacity-40";
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav aria-label={tr("Pagination")} className="mt-3 flex flex-wrap items-center justify-between gap-2 text-body-sm text-on-surface-variant">
      <span className="tabular">
        {from} à {to}{" "}{tr("sur")}{" "}{total}
      </span>
      <span className="flex items-center gap-2">
        <Link href={href(page - 1)} aria-disabled={page <= 1} tabIndex={page <= 1 ? -1 : undefined} className={cn(link, page <= 1 && off)}>
          <Icon name="chevron_left" size={18} />
          {tr("Précédent")}
        </Link>
        <span className="tabular" aria-live="polite">
          {tr("Page")}{" "}{page}{" "}{tr("sur")}{" "}{pages}
        </span>
        <Link href={href(page + 1)} aria-disabled={page >= pages} tabIndex={page >= pages ? -1 : undefined} className={cn(link, page >= pages && off)}>
          {tr("Suivant")}
          <Icon name="chevron_right" size={18} />
        </Link>
      </span>
    </nav>
  );
}
