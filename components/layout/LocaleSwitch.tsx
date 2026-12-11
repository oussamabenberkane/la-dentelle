"use client";

import { cn } from "@/lib/cn";
import { useLocale } from "@/lib/i18n/client";
import { LOCALE_COOKIE } from "@/lib/i18n/config";

/** French ⇄ Arabic. A full reload: `<html lang dir>` and every server-rendered string change. */
export function LocaleSwitch({ className }: { className?: string }) {
  const next = useLocale() === "fr" ? "ar" : "fr";
  return (
    <button
      type="button"
      lang={next}
      aria-label={next === "ar" ? "التبديل إلى العربية" : "Passer en français"}
      data-testid="locale-switch"
      onClick={() => {
        document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
        window.location.reload();
      }}
      className={cn(
        "grid h-10 min-w-10 place-items-center rounded-full border border-outline-variant bg-surface-container-lowest px-2.5 text-label-lg text-on-surface transition-colors hover:border-outline",
        className,
      )}
    >
      {next === "ar" ? "ع" : "FR"}
    </button>
  );
}
