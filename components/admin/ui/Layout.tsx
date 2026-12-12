"use client";

import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/client";

/** Page title row: title (+ count/hint) on the left, primary actions on the right (wraps on phones). */
export function PageHeader({
  title,
  actions,
  back,
  className,
}: {
  title: string;
  /** Accepted for callers, not shown: screens carry no subtitles. */
  description?: ReactNode;
  actions?: ReactNode;
  /** Back link rendered above the title (edit screens). */
  back?: ReactNode;
  className?: string;
}) {
  const tr = useT();
  return (
    <header className={cn("mb-5", className)}>
      {back && <div className="-ms-1 mb-1">{back}</div>}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-headline-sm font-bold text-on-surface">{tr(title)}</h1>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

/** White panel. `title` is a real heading (`h2`) so the page has a navigable outline. */
export function Panel({
  title,
  actions,
  children,
  className,
  bodyClassName,
  id,
  style,
}: {
  title?: string;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
  style?: CSSProperties;
}) {
  const tr = useT();
  return (
    <section id={id} style={style} className={cn("rounded-xl border border-outline-variant/50 bg-surface-container-lowest", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/40 px-4 py-3">
          <div className="min-w-0">
            {title && <h2 className="text-label-lg font-bold text-on-surface">{tr(title)}</h2>}
          </div>
          {actions}
        </div>
      )}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Row of search + filters above a table. Children wrap on small screens. */
export function Toolbar({ children, end, className }: { children?: ReactNode; end?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-3 flex flex-wrap items-center gap-2", className)} role="search">
      {children}
      {end && <div className="ms-auto flex flex-wrap items-center gap-2">{end}</div>}
    </div>
  );
}

/** One figure of a dashboard strip: label, value, optional note. Values are tabular. */
export function Stat({ label, value, note, emphasis, className }: { label: string; value: ReactNode; note?: ReactNode; emphasis?: boolean; className?: string }) {
  const tr = useT();
  return (
    <div className={cn("min-w-0 px-4 py-3", className)}>
      <p className="text-body-sm text-on-surface-variant">{tr(label)}</p>
      <p className={cn("tabular mt-0.5 whitespace-nowrap font-bold text-on-surface", emphasis ? "text-headline-md text-primary" : "text-headline-sm")}>{value}</p>
      {note && <p className="mt-0.5 text-body-sm text-on-surface-variant">{note}</p>}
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
