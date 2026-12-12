"use client";

import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/client";

/** Page title row: the title in the soft serif on the start side, actions on the end side (they wrap under it on phones). */
export function PageHeader({
  title,
  actions,
  back,
  count,
  className,
}: {
  title: string;
  /** Total shown beside the title (a people directory). */
  count?: number;
  /** Accepted for callers, not shown: screens carry no subtitles. */
  description?: ReactNode;
  actions?: ReactNode;
  /** Back link rendered above the title (edit screens). */
  back?: ReactNode;
  className?: string;
}) {
  const tr = useT();
  return (
    <header className={cn("mb-6", className)}>
      {back && <div className="-ms-1 mb-2">{back}</div>}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <h1 className="adm-page-title flex min-w-0 items-center gap-3 text-on-surface">
          {tr(title)}
          {count !== undefined && <span className="tabular rounded-full bg-(--adm-lime) px-2.5 py-0.5 text-label-lg font-semibold tracking-normal">{count}</span>}
        </h1>
        {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

/** Paper panel on the canvas. `title` is a real heading (`h2`) so the page has a navigable outline. */
export function Panel({
  title,
  actions,
  children,
  className,
  bodyClassName,
  id,
  style,
  flush,
}: {
  title?: string;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
  style?: CSSProperties;
  /** Body without padding (tables that run edge to edge). */
  flush?: boolean;
}) {
  const tr = useT();
  const head = Boolean(title || actions);
  return (
    <section id={id} style={style} className={cn("adm-panel min-w-0", className)}>
      {head && (
        <div className={cn("flex flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-5", flush ? "pb-3" : "pb-1")}>
          <div className="min-w-0">{title && <h2 className="text-label-lg font-semibold text-on-surface">{tr(title)}</h2>}</div>
          {actions}
        </div>
      )}
      <div className={cn(!flush && (head ? "px-4 pt-3 pb-4 sm:px-5 sm:pb-5" : "p-4 sm:p-5"), bodyClassName)}>{children}</div>
    </section>
  );
}

/** Row of search + filters above a table. Children wrap on small screens. */
export function Toolbar({ children, end, className }: { children?: ReactNode; end?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-3 flex flex-wrap items-center gap-2", className)} role="search">
      {children}
      {end && <div className="ms-auto flex max-w-full min-w-0 flex-wrap items-center gap-2">{end}</div>}
    </div>
  );
}

/** One figure: label, value in the serif, optional note. Values are tabular. */
export function Stat({ label, value, note, emphasis, className }: { label: string; value: ReactNode; note?: ReactNode; emphasis?: boolean; className?: string }) {
  const tr = useT();
  return (
    <div className={cn("min-w-0 p-4 sm:p-5", className)}>
      <p className="text-body-sm text-on-surface-variant">{tr(label)}</p>
      <p className={cn("adm-figure mt-1.5 whitespace-nowrap text-on-surface", emphasis ? "text-[2rem]" : "text-[clamp(1.25rem,5.5vw,1.625rem)]")}>{value}</p>
      {note && <p className="mt-1.5 text-body-sm text-on-surface-variant">{note}</p>}
    </div>
  );
}

/** Two-column editor layout: form on the left, side panels on the right (single column below xl). */
export function EditorGrid({ main, side }: { main: ReactNode; side?: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid min-w-0 grid-cols-1 gap-4">{main}</div>
      {side && <div className="grid min-w-0 grid-cols-1 content-start gap-4">{side}</div>}
    </div>
  );
}
