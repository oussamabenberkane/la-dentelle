"use client";

import { useRouter } from "next/navigation";
import { useLocale } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/config";
import { switchLocale } from "@/lib/i18n/switch-locale";
import { usePath } from "@/lib/i18n/use-path";
import { useSession } from "@/lib/store/session";
import { loginHref } from "./nav";

/** Language change = cookie + full reload, so `<html lang dir>` and server strings follow. */
export function useSwitchLang() {
  const current = useLocale();
  return (next: Locale) => {
    if (next === current) return;
    switchLocale(next);
  };
}

/** Account button: the account page when signed in, otherwise sign-in that returns here. */
export function useAccountAction() {
  const router = useRouter();
  const pathname = usePath();
  const { viewer } = useSession();
  return () => router.push(viewer ? "/compte" : loginHref(pathname));
}
