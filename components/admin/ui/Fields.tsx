"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { useT } from "@/lib/i18n/client";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { adminControl, adminTextarea } from "./controls";

interface Base {
  label: ReactNode;
  error?: string | null;
  hint?: ReactNode;
  /** Marks the field as mandatory (visual asterisk + aria-required). */
  required?: boolean;
  containerClassName?: string;
}

const Label = ({ label, required }: { label: ReactNode; required?: boolean }) => (
  <>
    {label}
    {required && (
      <span aria-hidden className="ms-0.5 text-error">
        *
      </span>
    )}
  </>
);

/** Single-line text. Label, error (role=alert) and hint are wired with aria-describedby. */
export function InputField({ label, error, hint, required, containerClassName, className, ...rest }: Base & Omit<ComponentProps<"input">, "id" | "required">) {
  return (
    <Field label={<Label label={label} required={required} />} error={error} hint={hint} className={containerClassName}>
      {({ id, describedBy, invalid }) => (
        <input id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} aria-required={required || undefined} className={cn(adminControl, className)} {...rest} />
      )}
    </Field>
  );
}

export function TextAreaField({ label, error, hint, required, containerClassName, className, ...rest }: Base & Omit<ComponentProps<"textarea">, "id" | "required">) {
  return (
    <Field label={<Label label={label} required={required} />} error={error} hint={hint} className={containerClassName}>
      {({ id, describedBy, invalid }) => (
        <textarea id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} aria-required={required || undefined} className={cn(adminTextarea, className)} {...rest} />
      )}
    </Field>
  );
}

export interface Option {
  value: string;
  label: string;
}

export function SelectField({
  label,
  error,
  hint,
  required,
  containerClassName,
  className,
  options,
  placeholder,
  value,
  onChange,
  disabled,
}: Base & {
  options: readonly Option[];
  placeholder?: string;
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  disabled?: boolean;
  className?: string;
}) {
  const tr = useT();
  const items = [...(placeholder !== undefined ? [{ value: "", label: tr(placeholder) }] : []), ...options.map((o) => ({ value: o.value, label: tr(o.label) }))];
  return (
    <Field label={<Label label={label} required={required} />} error={error} hint={hint} className={containerClassName}>
      {({ id, describedBy, invalid }) => (
        <Select id={id} describedBy={describedBy} invalid={invalid} disabled={disabled} value={value} options={items} onChange={(v) => onChange({ target: { value: v } })} className={className} />
      )}
    </Field>
  );
}

/**
 * Number input that keeps what the user typed (so "12," or an empty field never flickers) and reports
 * `number | null`. `decimal` allows a fractional part (coordinates). `suffix` ("DA", "min") sits inside.
 */
export function NumberField({
  label,
  error,
  hint,
  required,
  containerClassName,
  value,
  onChange,
  decimal,
  suffix,
  min,
  max,
  ...rest
}: Base &
  Omit<ComponentProps<"input">, "id" | "required" | "value" | "onChange" | "type" | "min" | "max"> & {
    value: number | null | undefined;
    onChange: (value: number | null) => void;
    decimal?: boolean;
    suffix?: string;
    min?: number;
    max?: number;
  }) {
  const [raw, setRaw] = useState(value == null ? "" : String(value));
  const [seen, setSeen] = useState(value);
  // Follow external changes (reset, loaded data) but not our own echo of what the user typed.
  if (seen !== value) {
    setSeen(value);
    const parsed = raw === "" || raw === "-" ? null : Number(raw.replace(",", "."));
    if (parsed !== (value ?? null)) setRaw(value == null ? "" : String(value));
  }

  return (
    <Field label={<Label label={label} required={required} />} error={error} hint={hint} className={containerClassName}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          <input
            id={id}
            type="text"
            inputMode={decimal ? "decimal" : "numeric"}
            autoComplete="off"
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            aria-required={required || undefined}
            value={raw}
            onChange={(e) => {
              const next = e.target.value.replace(decimal ? /[^0-9.,-]/g : /[^0-9-]/g, "");
              setRaw(next);
              if (next === "" || next === "-") return onChange(null);
              const n = Number(next.replace(",", "."));
              if (!Number.isNaN(n)) onChange(n);
            }}
            onBlur={() => {
              if (raw === "" || raw === "-") return;
              let n = Number(raw.replace(",", "."));
              if (Number.isNaN(n)) return;
              if (min !== undefined) n = Math.max(min, n);
              if (max !== undefined) n = Math.min(max, n);
              setRaw(String(n));
              onChange(n);
            }}
            className={cn(adminControl, "tabular-nums", suffix && "pe-12")}
            {...rest}
          />
          {suffix && <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-body-sm text-on-surface-variant">{suffix}</span>}
        </div>
      )}
    </Field>
  );
}

/** Checkbox with its label (≥ 32 px target on desktop, 44 px on touch). */
export function CheckField({ label, hint, checked, onChange, disabled }: { label: ReactNode; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex flex-wrap items-center gap-x-2.5">
      <label htmlFor={id} className="flex min-h-(--adm-ctl-h-sm) cursor-pointer items-center gap-2.5">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="adm-check"
        />
        <span className="text-body-sm text-on-surface">{label}</span>
      </label>
      {hint && <span className="text-body-sm text-on-surface-variant">{hint}</span>}
    </div>
  );
}

/** Form-level error (what went wrong + how to fix it), announced to screen readers. */
export function FormError({ message, className }: { message: string | null | undefined; className?: string }) {
  const tr = useT();
  if (!message) return null;
  return (
    <p role="alert" className={cn("flex items-start gap-2 rounded-lg bg-error-container px-3 py-2 text-body-sm text-on-error-container", className)}>
      <Icon name="error" size={18} className="mt-0.5" />
      <span>{tr(message)}</span>
    </p>
  );
}

/** Group of related fields with a visible legend. */
export function FieldGroup({ legend, hint, children, className }: { legend: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  const tr = useT();
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="mb-2 text-label-lg font-semibold text-on-surface">{tr(legend)}</legend>
      {hint && <p className="-mt-1 mb-2 text-body-sm text-on-surface-variant">{hint}</p>}
      {children}
    </fieldset>
  );
}
