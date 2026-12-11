import { formatDate, formatDay, formatNumber, formatTime } from "@/lib/format";
import type { Locale } from "./config";

/** Algerian month names. Digits stay Western (as used in Algeria). */
const MONTHS_AR = ["جانفي", "فيفري", "مارس", "أفريل", "ماي", "جوان", "جويلية", "أوت", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const ALGIERS_OFFSET = 60 * 60_000;

/** Locale-aware twins of `lib/format.ts` (deterministic, no Intl). */
export function formatters(locale: Locale) {
  const ar = locale === "ar";
  const day = (ts: number) => {
    if (!ar) return formatDay(ts);
    const d = new Date(ts + ALGIERS_OFFSET);
    return `${d.getUTCDate()} ${MONTHS_AR[d.getUTCMonth()]}`;
  };
  const date = (ts: number) => (ar ? `${day(ts)} ${new Date(ts + ALGIERS_OFFSET).getUTCFullYear()}` : formatDate(ts));
  const currency = ar ? "دج" : "DA";
  const minutes = ar ? "دقيقة" : "min";
  return {
    currency,
    price: (value: number) => `${formatNumber(value)} ${currency}`,
    day,
    date,
    time: formatTime,
    dateTime: (ts: number) => `${date(ts)} ${ar ? "على الساعة" : "à"} ${formatTime(ts)}`,
    eta: (min: number, max: number) => (min === max ? `${min} ${minutes}` : `${min}–${max} ${minutes}`),
  };
}
