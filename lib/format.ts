/**
 * Deterministic formatters. We avoid Intl/toLocale* so that server-rendered and
 * client-rendered text are byte-identical (no hydration drift between Node & browser ICU).
 */

const NBSP = " ";

/** 1100 -> "1 100" (non-breaking thin grouping) */
export function formatNumber(value: number): string {
  const sign = value < 0 ? "-" : "";
  const digits = Math.round(Math.abs(value)).toString();
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

/** 1100 -> "1 100 DA" */
export function formatPrice(value: number): string {
  return `${formatNumber(value)}${NBSP}DA`;
}

/** "550489211" -> "550 48 92 11" */
export function formatPhone(national: string): string {
  const d = national.replace(/\D/g, "").slice(-9);
  if (d.length !== 9) return national;
  return `${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 7)} ${d.slice(7, 9)}`;
}

/** "550489211" -> "+213 550 48 92 11", every space non-breaking so the number never wraps. */
export function formatPhoneIntl(national: string): string {
  const d = national.replace(/\D/g, "").slice(-9);
  if (d.length !== 9) return national;
  return `+213${NBSP}${d.slice(0, 3)}${NBSP}${d.slice(3, 5)}${NBSP}${d.slice(5, 7)}${NBSP}${d.slice(7, 9)}`;
}

/** Normalises user input like "+213 550 48 92 11" / "00213550489211" / "0550489211" to 9 national digits */
export function normalizePhone(input: string): string {
  let d = input.replace(/\D/g, "");
  if (d.startsWith("00213")) d = d.slice(5);
  else if (d.startsWith("213")) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  return d;
}

export function isValidAlgerianMobile(input: string): boolean {
  return /^[567]\d{8}$/.test(normalizePhone(input));
}

export function isValidEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.trim());
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const ALGIERS_OFFSET = 60 * 60_000; // UTC+1, no DST

function algiers(ts: number) {
  return new Date(ts + ALGIERS_OFFSET);
}

/** "14 octobre" */
export function formatDay(ts: number): string {
  const d = algiers(ts);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "14 octobre 2026" */
export function formatDate(ts: number): string {
  return `${formatDay(ts)} ${algiers(ts).getUTCFullYear()}`;
}

/** "20:20" in Algiers time */
export function formatTime(ts: number): string {
  const d = algiers(ts);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** "14 octobre 2026 à 20:20" in Algiers time */
export function formatDateTime(ts: number): string {
  return `${formatDate(ts)} à ${formatTime(ts)}`;
}

/** Algiers wall-clock value for an `<input type="datetime-local">` ("2026-10-14T20:20"), "" when null. */
export function toAlgiersInput(ts: number | null): string {
  if (ts === null) return "";
  const d = algiers(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** Inverse of `toAlgiersInput`: epoch ms of that Algiers wall-clock time, null when empty or invalid. */
export function fromAlgiersInput(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const ms = Date.parse(`${value}:00+01:00`);
  return Number.isNaN(ms) ? null : ms;
}

export function pluralize(n: number, one: string, many: string) {
  return `${n} ${n > 1 ? many : one}`;
}

/** Delivery window: "30–45 min". */
export const formatEta = (min: number, max: number): string => (min === max ? `${min} min` : `${min}–${max} min`);
