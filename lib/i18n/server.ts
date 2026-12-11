import { lang } from "next/root-params";
import { dictionaryOf } from "./dictionaries";
import { DEFAULT_LOCALE, isLocale, type Locale } from "./config";
import { formatters } from "./format";
import { createT } from "./translate";

/** Server Components only (root params are not available in Server Actions or Route Handlers). */
export async function getLocale(): Promise<Locale> {
  const value = await lang();
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export async function getT() {
  return createT(dictionaryOf(await getLocale()));
}

export async function getFormat() {
  return formatters(await getLocale());
}
