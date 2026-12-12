"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/client";

/**
 * Toggle (role="switch"). Pass `label` for a visible label; an unlabelled switch needs `aria-label`.
 * The track is 44×24; the label row is also a tap target.
 */
export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
  pending,
  "aria-label": ariaLabel,
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  pending?: boolean;
  "aria-label"?: string;
  className?: string;
}) {
  const id = useId();
  const tr = useT();
  const button = (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={label ? undefined : ariaLabel}
      aria-describedby={description ? `${id}-d` : undefined}
      aria-busy={pending || undefined}
      disabled={disabled || pending}
      onClick={() => onChange(!checked)}
      className={cn(
        "adm-switch relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors touch-manipulation",
        "after:absolute after:-inset-2 after:content-[''] pointer-coarse:after:-inset-3",
        checked ? "border-primary-container bg-primary-container" : "border-(--adm-line-strong) bg-surface-container-highest",
        "disabled:opacity-50 disabled:cursor-not-allowed",
      )}
    >
      <span className={cn("adm-switch-thumb ms-0.5 block size-[1.125rem] rounded-full transition-transform duration-150", checked ? "bg-(--adm-lime)" : "bg-surface-container-lowest shadow-card")} />
    </button>
  );
  if (!label) return <span className={className}>{button}</span>;
  return (
    <div className={cn("flex items-center justify-between gap-4", className)}>
      <label htmlFor={id} className="min-w-0 cursor-pointer py-1">
        <span className="block text-label-lg font-semibold text-on-surface">{tr(label)}</span>
        {description && (
          <span id={`${id}-d`} className="block text-body-sm text-on-surface-variant">
            {tr(description)}
          </span>
        )}
      </label>
      {button}
    </div>
  );
}
