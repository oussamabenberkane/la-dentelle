"use client";

import { useState } from "react";
import { FlagDz, FlagFr } from "@/components/dentelle-hero/LangSwitch";
import { cn } from "@/lib/cn";
import { useLocale } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/config";
import { switchLocale } from "@/lib/i18n/switch-locale";

const OPTIONS: { id: Locale; short: string; Flag: typeof FlagFr; label: string }[] = [
  { id: "fr", short: "FR", Flag: FlagFr, label: "Passer en français" },
  { id: "ar", short: "عربي", Flag: FlagDz, label: "التبديل إلى العربية" },
];

/**
 * French ⇄ Arabic flag pill. The chip slides under the chosen language, the page fades, then it reloads so
 * `<html lang dir>` and every server-rendered string change.
 */
export function LocaleSwitch({ className }: { className?: string }) {
  const current = useLocale();
  const [shown, setShown] = useState<Locale | null>(null);
  const active = shown ?? current;

  const pick = (next: Locale) => {
    if (next === active) return;
    setShown(next);
    switchLocale(next);
  };

  return (
    <div
      role="radiogroup"
      dir="ltr"
      aria-label="Langue / اللغة"
      data-testid="locale-switch"
      className={cn("relative grid h-10 grid-cols-2 rounded-full bg-surface-container p-0.5", className)}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-0.5 start-0.5 w-[calc(50%-0.125rem)] rounded-full bg-surface-container-lowest shadow-card transition-transform duration-200 ease-out motion-reduce:transition-none",
          active === "ar" && "translate-x-full",
        )}
      />
      {OPTIONS.map(({ id, short, Flag, label }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={active === id}
          aria-label={label}
          lang={id}
          onClick={() => pick(id)}
          className={cn(
            "relative flex min-w-9 items-center justify-center gap-1.5 rounded-full px-2 text-label-md font-bold transition-colors duration-200",
            active === id ? "cursor-default text-primary" : "text-on-surface-variant hover:text-on-surface",
          )}
        >
          <Flag className={cn("size-5 shrink-0 rounded-full ring-1 ring-black/10", active !== id && "opacity-70")} />
          <span className="max-md:sr-only">{short}</span>
        </button>
      ))}
    </div>
  );
}
