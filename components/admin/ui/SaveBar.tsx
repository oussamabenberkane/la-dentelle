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
    <div className="sticky bottom-(--adm-bottom-offset,0px) z-20 -mx-4 mt-6 border-t border-outline-variant/60 bg-surface/95 px-4 py-3 backdrop-blur-sm supports-[backdrop-filter]:bg-surface/85 md:-mx-6 md:px-6">
      <FormError message={error} className="mb-2" />
      <div className="flex flex-wrap items-center justify-end gap-3">
        <p aria-live="polite" className={cn("me-auto flex items-center gap-1.5 text-body-sm", dirty ? "text-secondary" : "text-on-surface-variant")}>
          {dirty ? (
            <>
              <Icon name="edit" size={16} />
              {tr("Modifications non enregistrées")}
            </>
          ) : done ? (
            <>
              <Icon name="check_circle" size={16} className="text-primary" />
              {tr(done)}
            </>
          ) : null}
        </p>
        {onReset && dirty && (
          <Btn variant="ghost" onClick={onReset} disabled={pending}>
            {tr(resetLabel)}
          </Btn>
        )}
        <Btn variant="primary" icon="check" loading={pending} disabled={disabled || (!dirty && !error)} onClick={onSave}>
          {tr(verb)}
        </Btn>
      </div>
    </div>
  );
}
