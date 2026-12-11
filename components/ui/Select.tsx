"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./Icon";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  id?: string;
  /** Posts the value with a surrounding <form>. */
  name?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  "aria-label"?: string;
  placeholder?: string;
  className?: string;
}

/**
 * Brand-styled replacement for <select> (the native popup cannot be styled). Focus stays on the button;
 * the list is driven with aria-activedescendant: arrows, Home/End, Enter, Escape and type-ahead.
 */
export function Select({ value, onChange, options, id, name, disabled, invalid, describedBy, placeholder, className, ...rest }: SelectProps) {
  const auto = useId();
  const baseId = id ?? auto;
  const listId = `${baseId}-list`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const selected = options.findIndex((o) => o.value === value);

  const show = () => {
    setActive(Math.max(0, selected));
    setOpen(true);
  };
  const choose = (i: number) => {
    const o = options[i];
    if (!o || o.disabled) return;
    onChange(o.value);
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const move = (from: number, step: 1 | -1) => {
    for (let i = from + step; i >= 0 && i < options.length; i += step) if (!options[i].disabled) return setActive(i);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "Tab") return setOpen(false);
    const handled = ["Escape", "ArrowDown", "ArrowUp", "Home", "End", "Enter", " "].includes(e.key);
    if (handled) {
      e.preventDefault();
      // Escape closes the list, not the sheet or dialog around it.
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
    }
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "ArrowDown") move(active, 1);
    else if (e.key === "ArrowUp") move(active, -1);
    else if (e.key === "Home") move(-1, 1);
    else if (e.key === "End") move(options.length, -1);
    else if (e.key === "Enter" || e.key === " ") choose(active);
    else if (e.key.length === 1) {
      const found = options.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      if (found >= 0) setActive(found);
    }
  };

  return (
    <div ref={root} className={cn("relative", className)}>
      {name && <input type="hidden" name={name} value={value} />}
      <button
        id={baseId}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        aria-label={rest["aria-label"]}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        onBlur={(e) => {
          if (!root.current?.contains(e.relatedTarget)) setOpen(false);
        }}
        className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest ps-3.5 pe-2.5 text-start text-body-md text-on-surface transition-colors hover:border-outline focus-visible:border-primary-container disabled:cursor-not-allowed disabled:opacity-55 aria-[invalid=true]:border-error"
      >
        <span className={cn("truncate", selected < 0 && "text-outline")}>{selected >= 0 ? options[selected].label : (placeholder ?? "")}</span>
        <Icon name="expand_more" size={20} className={cn("shrink-0 text-outline transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ul
          ref={list}
          id={listId}
          role="listbox"
          className="animate-swap-in absolute inset-x-0 top-full z-50 mt-1.5 max-h-64 min-w-max overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-lowest p-1 shadow-float"
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === selected}
              aria-disabled={o.disabled || undefined}
              // pointerdown would blur the button and close the list before the click lands
              onPointerDown={(e) => e.preventDefault()}
              onPointerMove={() => !o.disabled && setActive(i)}
              onClick={() => choose(i)}
              className={cn(
                "flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-body-md",
                i === active && "bg-surface-container",
                i === selected && "font-bold text-primary",
                o.disabled && "cursor-not-allowed opacity-50",
              )}
            >
              <span>{o.label}</span>
              {i === selected && <Icon name="check" size={18} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
