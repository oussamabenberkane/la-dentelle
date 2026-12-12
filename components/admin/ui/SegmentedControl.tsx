"use client";

import Link from "next/link";
import { useRef, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/client";

export interface Segment<T extends string> {
  value: T;
  label: string;
  /** Short count or hint displayed after the label. */
  badge?: string | number;
}

const item = (active: boolean) =>
  cn(
    "inline-flex min-h-(--adm-ctl-h-sm) items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-label-md min-[400px]:px-3.5 font-semibold transition-colors touch-manipulation",
    active ? "bg-surface-container-lowest text-on-surface shadow-card" : "text-on-surface-variant hover:text-on-surface",
  );
const track = "inline-flex max-w-full items-center gap-0.5 overflow-x-auto adm-noscrollbar rounded-full bg-surface-container-high p-1";

/** Single choice among a few options (radiogroup, arrow keys move the selection). */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  "aria-label": ariaLabel,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: readonly Segment<T>[];
  "aria-label": string;
  className?: string;
}) {
  const tr = useT();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (e: KeyboardEvent, index: number) => {
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (index + delta + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={tr(ariaLabel)} className={cn(track, className)}>
      {options.map((o, i) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => move(e, i)}
            className={item(active)}
          >
            {tr(o.label)}
            {o.badge !== undefined && <span className={cn("tabular rounded-full px-1.5 text-label-md", active ? "bg-(--adm-lime)" : "bg-surface-container-lowest/70")}>{o.badge}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Same look, but each option is a link (server-driven filters such as `?range=7d`). */
export function SegmentedLinks({
  options,
  activeValue,
  "aria-label": ariaLabel,
  className,
}: {
  /** Hrefs are precomputed: server pages cannot pass a function to this client component. */
  options: readonly (Segment<string> & { href: string })[];
  activeValue: string;
  "aria-label": string;
  className?: string;
}) {
  const tr = useT();
  return (
    <nav aria-label={tr(ariaLabel)} className={cn(track, className)}>
      {options.map((o) => (
        <Link key={o.value} href={o.href} replace scroll={false} aria-current={o.value === activeValue ? "true" : undefined} className={item(o.value === activeValue)}>
          {tr(o.label)}
        </Link>
      ))}
    </nav>
  );
}
