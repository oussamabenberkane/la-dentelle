import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";

export type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "danger-solid";
export type BtnSize = "md" | "sm";

const VARIANTS: Record<BtnVariant, string> = {
  primary: "bg-primary-container text-on-primary hover:bg-primary",
  secondary: "border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low hover:border-(--adm-line-strong)",
  ghost: "text-on-surface hover:bg-surface-container-high",
  danger: "border border-error/40 bg-surface-container-lowest text-error hover:bg-error-container/60",
  "danger-solid": "bg-error text-on-error hover:bg-on-error-container",
};

const SIZES: Record<BtnSize, string> = {
  md: "min-h-(--adm-ctl-h) px-4 gap-1.5 text-label-lg",
  sm: "min-h-(--adm-ctl-h-sm) px-3 gap-1 text-label-md",
};

interface Common {
  variant?: BtnVariant;
  size?: BtnSize;
  icon?: string;
  loading?: boolean;
  className?: string;
  children?: ReactNode;
}

export function btnClasses({ variant = "secondary", size = "md", className }: Pick<Common, "variant" | "size" | "className">) {
  return cn(
    "inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap select-none touch-manipulation",
    "transition-[background-color,border-color,transform] duration-150 active:scale-[0.98]",
    "disabled:opacity-50 disabled:pointer-events-none aria-disabled:opacity-50 aria-disabled:pointer-events-none",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

function Inner({ icon, loading, children, size }: Common) {
  const px = size === "sm" ? 16 : 18;
  return (
    <>
      {loading ? (
        <span className="inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />
      ) : (
        icon && <Icon name={icon} size={px} />
      )}
      {children}
    </>
  );
}

/** Admin button. `loading` disables it and shows a spinner (pending server action). */
export function Btn({ variant, size, icon, loading, className, children, disabled, type = "button", ...rest }: Common & Omit<ComponentProps<"button">, "children">) {
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={btnClasses({ variant, size, className })} {...rest}>
      <Inner icon={icon} loading={loading} size={size}>
        {children}
      </Inner>
    </button>
  );
}

export function BtnLink({ variant, size, icon, className, children, ...rest }: Common & Omit<ComponentProps<typeof Link>, "children">) {
  return (
    <Link className={btnClasses({ variant, size, className })} {...rest}>
      <Inner icon={icon} size={size}>
        {children}
      </Inner>
    </Link>
  );
}

/** Icon-only button: `label` is the accessible name (and tooltip). */
export function IconBtn({
  icon,
  label,
  variant = "ghost",
  className,
  ...rest
}: { icon: string; label: string; variant?: "ghost" | "danger"; className?: string } & Omit<ComponentProps<"button">, "children" | "aria-label">) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "inline-grid min-h-(--adm-ctl-h-sm) min-w-(--adm-ctl-h-sm) place-items-center rounded-full touch-manipulation transition-colors",
        "disabled:opacity-40 disabled:pointer-events-none",
        variant === "danger" ? "text-error hover:bg-error-container/60" : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface",
        className,
      )}
      {...rest}
    >
      <Icon name={icon} size={20} />
    </button>
  );
}

/** Plain `<a>` styled as a button: downloads and API routes (never client-side navigation). */
export function BtnAnchor({ variant, size, icon, className, children, ...rest }: Common & Omit<ComponentProps<"a">, "children">) {
  return (
    <a className={btnClasses({ variant, size, className })} {...rest}>
      <Inner icon={icon} size={size}>
        {children}
      </Inner>
    </a>
  );
}
