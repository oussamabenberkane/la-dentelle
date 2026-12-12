"use client";

import { LOCALE_COOKIE, type Locale } from "./config";

/** Time the chip slides and the page fades out before the reload in the new language. */
export const LOCALE_SWITCH_MS = 240;
const FLAG = "ld_lang_switched";

// The fade-in on the new page is started before first paint by an inline script in app/[lang]/layout.tsx.

/** Cookie + soft fade-out + full reload, so `<html lang dir>` and server strings follow. */
export function switchLocale(next: Locale) {
  document.documentElement.classList.add("ld-lang-leave");
  window.setTimeout(() => {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    sessionStorage.setItem(FLAG, "1");
    // replace (not reload) is a navigation, so the browser can cross-fade old and new page
    window.location.replace(window.location.href);
  }, LOCALE_SWITCH_MS);
}
