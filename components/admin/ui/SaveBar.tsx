"use client";

import { useT } from "@/lib/i18n/client";
import { useEffect } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { Btn } from "./Btn";
import { FormError } from "./Fields";

/**
 * Sticky bar at the bottom of an editor. Shows whether there are unsaved changes, the form error from the
 * last attempt, and the save button. The button label is the verb ("Enregistrer"); after a success the
 * bar confirms with the matching participle (`done`, e.g. "Enregistré").
 */
export function SaveBar({
  dirty,
  pending,
  done,
  error,
  onSave,
  onReset,
  verb = "Enregistrer",
  resetLabel = "Annuler les modifications",
  disabled,
  inPanel,
}: {
  dirty: boolean;
  pending: boolean;
  /** Participle shown after a successful save ("Enregistré"). */
  done?: string | null;
  error?: string | null;
  onSave: () => void;
  onReset?: () => void;
  verb?: string;
  resetLabel?: string;
  disabled?: boolean;
  /** Bar sits inside a Panel body (p-4): bleed to the card edges and round the bottom corners. */
  inPanel?: boolean;
}) {
  const tr = useT();
  // Warn before leaving the page with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  return (
    <div className={cn(
        "sticky bottom-(--adm-bottom-offset,0px) z-20 mt-6 border-t border-outline-variant/60 bg-surface/95 py-3 backdrop-blur-sm supports-[backdrop-filter]:bg-surface/85",
        inPanel ? "-mx-4 -mb-4 rounded-b-xl px-4" : "-mx-4 px-4 md:-mx-6 md:px-6",
      )}>
      <FormError message={error} className="mb-2" />
      <div className="flex items-center justify-end gap-2 sm:gap-3">
        <p aria-live="polite" className={cn("me-auto flex min-w-0 items-center gap-1.5 text-body-sm", dirty ? "text-secondary" : "text-on-surface-variant")}>
          {dirty ? (
            <>
              <Icon name="edit" size={16} className="shrink-0" />
              <span className="truncate">{tr("Modifications non enregistrées")}</span>
            </>
          ) : done ? (
            <>
              <Icon name="check_circle" size={16} className="shrink-0 text-primary" />
              <span className="truncate">{tr(done)}</span>
            </>
          ) : null}
        </p>
        {onReset && dirty && (
          <Btn variant="ghost" size="sm" className="shrink-0" onClick={onReset} disabled={pending} aria-label={tr(resetLabel)}>
            <span className="sm:hidden">{tr("Annuler")}</span>
            <span className="hidden sm:inline">{tr(resetLabel)}</span>
          </Btn>
        )}
        <Btn variant="primary" className="shrink-0" icon="check" loading={pending} disabled={disabled || (!dirty && !error)} onClick={onSave}>
          {tr(verb)}
        </Btn>
      </div>
    </div>
  );
}
