export const LOCALES = ["fr", "ar"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "fr";
export const LOCALE_COOKIE = "ld_lang";

export const isLocale = (value: unknown): value is Locale => (LOCALES as readonly unknown[]).includes(value);
export const dirOf = (locale: Locale) => (locale === "ar" ? "rtl" : "ltr");

/** The proxy rewrites `/menu` to `/fr/menu`: the server sees the prefix, the browser does not. */
export const stripLocale = (path: string) => path.replace(/^\/(fr|ar)(?=\/|$)/, "") || "/";
