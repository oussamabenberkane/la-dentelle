"use client";

import { useRef, type KeyboardEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/client";

export interface TabItem<Id extends string> {
  id: Id;
  label: string;
  icon: string;
  /** Unsaved edits in this tab: shows a dot and an accessible note. */
  dirty?: boolean;
}

/**
 * Tab strip (role="tablist"). Equal-width and stacked icon-over-label on phones, inline from `sm`.
 * Arrow keys, Home and End move between tabs. Panels are the caller's: give each one
 * `id="panel-<id>"`, `role="tabpanel"`, `aria-labelledby="tab-<id>"` and keep them mounted.
 */
export function Tabs<Id extends string>({ label, tabs, value, onChange, className }: { label: string; tabs: readonly TabItem<Id>[]; value: Id; onChange: (id: Id) => void; className?: string }) {
  const tr = useT();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const rtl = document.documentElement.dir === "rtl";
    const next = e.key === "ArrowRight" ? (rtl ? -1 : 1) : e.key === "ArrowLeft" ? (rtl ? 1 : -1) : e.key === "Home" ? "first" : e.key === "End" ? "last" : null;
    if (next === null) return;
    e.preventDefault();
    const target = next === "first" ? 0 : next === "last" ? tabs.length - 1 : (index + next + tabs.length) % tabs.length;
    const id = tabs[target].id;
    onChange(id);
    refs.current[id]?.focus();
  };
  return (
    <div role="tablist" aria-label={tr(label)} className={cn("mb-4 flex gap-0.5 border-b border-outline-variant/60 sm:gap-1", className)}>
      {tabs.map((t, i) => {
        const on = value === t.id;
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[t.id] = el;
            }}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={on}
            aria-controls={`panel-${t.id}`}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "relative -mb-px flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 border-b-2 px-1 text-center text-label-md font-bold leading-tight touch-manipulation sm:min-h-11 sm:flex-none sm:flex-row sm:gap-2 sm:px-4 sm:text-label-lg",
              on ? "border-primary text-primary" : "border-transparent text-on-surface-variant hover:text-on-surface",
            )}
          >
            <Icon name={t.icon} size={20} />
            <span className="min-w-0 sm:whitespace-nowrap">{tr(t.label)}</span>
            {t.dirty && (
              <>
                <span aria-hidden className="absolute end-1 top-1 size-2 rounded-full bg-secondary sm:static" />
                <span className="sr-only">{tr("Modifications non enregistrées")}</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
