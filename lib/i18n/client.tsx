"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { DEFAULT_LOCALE, type Locale } from "./config";
import { formatters } from "./format";
import { createT, type Dictionary, type TFunction } from "./translate";

const I18nContext = createContext<{ locale: Locale; t: TFunction }>({ locale: DEFAULT_LOCALE, t: createT({}) });

export function I18nProvider({ locale, dictionary, children }: { locale: Locale; dictionary: Dictionary; children: ReactNode }) {
  const value = useMemo(() => ({ locale, t: createT(dictionary) }), [locale, dictionary]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useT = () => useContext(I18nContext).t;
export const useLocale = () => useContext(I18nContext).locale;

export function useFormat() {
  const locale = useLocale();
  return useMemo(() => formatters(locale), [locale]);
}
