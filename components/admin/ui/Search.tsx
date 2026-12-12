"use client";

import { useT } from "@/lib/i18n/client";
import { usePath } from "@/lib/i18n/use-path";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { adminControl } from "./controls";

/** Controlled search box with a clear button. `label` is the accessible name (not a placeholder only). */
export function SearchField({
  value,
  onChange,
  label,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
}) {
  const tr = useT();
  return (
    <div className={cn("relative min-w-48 flex-1 sm:max-w-80", className)}>
      <Icon name="search" size={18} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
      <input
        type="search"
        role="searchbox"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? label}
        autoComplete="off"
        className={cn(adminControl, "rounded-full ps-10 pe-10 [&::-webkit-search-cancel-button]:appearance-none")}
      />
      {value && (
        <button
          type="button"
          aria-label={tr("Effacer la recherche")}
          onClick={() => onChange("")}
          className="absolute end-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container-high"
        >
          <Icon name="close" size={16} />
        </button>
      )}
    </div>
  );
}

/**
 * Search stored in the URL (`?q=`) so a server page can query the database: debounced, resets `page`,
 * keeps the other params, and the result is shareable / survives a refresh.
 */
export function UrlSearch({ label, placeholder, param = "q" }: { label: string; placeholder?: string; param?: string }) {
  const router = useRouter();
  const pathname = usePath();
  const params = useSearchParams();
  const current = params.get(param) ?? "";
  const [value, setValue] = useState(current);
  const [pending, start] = useTransition();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      const next = new URLSearchParams(params.toString());
      if (value.trim()) next.set(param, value.trim());
      else next.delete(param);
      next.delete("page");
      start(() => router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false }));
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <div className="relative min-w-48 flex-1 sm:max-w-80" aria-busy={pending || undefined}>
      <SearchField value={value} onChange={setValue} label={label} placeholder={placeholder} className="max-w-none" />
    </div>
  );
}
