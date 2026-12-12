"use client";

import { useState } from "react";
import { FlagDz, FlagFr, LANG_SLIDE_MS } from "@/components/dentelle-hero/LangSwitch";
import { cn } from "@/lib/cn";
import { useLocale } from "@/lib/i18n/client";
import { LOCALE_COOKIE, type Locale } from "@/lib/i18n/config";

const OPTIONS: { id: Locale; short: string; Flag: typeof FlagFr; label: string }[] = [
  { id: "fr", short: "FR", Flag: FlagFr, label: "Passer en français" },
  { id: "ar", short: "عربي", Flag: FlagDz, label: "التبديل إلى العربية" },
];

const flag = "size-5 shrink-0 rounded-full ring-1 ring-black/10";

/**
 * Compact flag switch for the admin sidebar and drawer. A chip slides under the chosen language, then the page
 * reloads in it. In the narrow rail only the flag of the other language shows, as one button.
 */
export function LangPill({ className }: { className?: string }) {
  const current = useLocale();
  const [shown, setShown] = useState<Locale | null>(null);
  const active = shown ?? current;

  const pick = (next: Locale) => {
    if (next === active) return;
    setShown(next);
    window.setTimeout(() => {
      document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
      window.location.reload();
    }, LANG_SLIDE_MS);
  };

  const other = OPTIONS.find((o) => o.id !== active) ?? OPTIONS[0];

  return (
    <>
      <div className="adm-full-block">
      <div
        role="radiogroup"
        dir="ltr"
        aria-label="Langue / اللغة"
        className={cn("relative grid h-9 grid-cols-2 rounded-full bg-primary-container/40 p-0.5", className)}
      >
        <span
          aria-hidden
          className={cn(
            "absolute inset-y-0.5 start-0.5 w-[calc(50%-0.125rem)] rounded-full bg-on-primary shadow-card transition-transform duration-200 ease-out motion-reduce:transition-none",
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
              "relative flex min-w-0 items-center justify-center gap-1.5 rounded-full px-2 text-label-md font-bold transition-colors duration-200",
              active === id ? "cursor-default text-primary" : "text-inverse-primary hover:text-on-primary",
            )}
          >
            <Flag className={cn(flag, active !== id && "opacity-70")} />
            <span>{short}</span>
          </button>
        ))}
      </div>
      </div>
      <button
        type="button"
        lang={other.id}
        aria-label={other.label}
        onClick={() => pick(other.id)}
        className="adm-rail-flex mx-auto size-9 items-center justify-center rounded-full text-inverse-primary hover:bg-primary-container/40"
      >
        <other.Flag className={flag} />
      </button>
    </>
  );
}
