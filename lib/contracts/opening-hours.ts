/**
 * Opening-hours logic: pure, deterministic, Algiers time (UTC+1, no DST), same approach as
 * `lib/format.ts`. Safe on server and client. All timestamps are epoch milliseconds.
 *
 * Schedule: `weekday` 0 = Sunday … 6 = Saturday (JS `getUTCDay()` convention), `opens` / `closes`
 * "HH:MM". Several ranges per day are allowed. A range with `closes <= opens` runs past midnight
 * and belongs to its start day (18:00 → 01:00 on Friday closes Saturday 01:00).
 * Closures: whole days (`YYYY-MM-DD`, Algiers); a closure removes every range starting that day.
 */

export interface OpeningRange {
  weekday: number;
  opens: string;
  closes: string;
}

export interface ClosureDay {
  date: string;
}

export interface OpeningState {
  /** Orders accepted right now (in hours AND not paused). */
  open: boolean;
  paused: boolean;
  /** End of the current opening interval, when inside one (even if paused). */
  closesAt: number | null;
  /** Start of the next opening interval after `ts`, null if none within 14 days. */
  nextOpeningAt: number | null;
}

const MIN = 60_000;
const DAY = 86_400_000;
const ALGIERS_OFFSET = 60 * MIN;
const LOOKAHEAD_DAYS = 14;

/** `YYYY-MM-DD` of the Algiers calendar day containing `ts`. */
export function algiersDateKey(ts: number): string {
  const d = new Date(ts + ALGIERS_OFFSET);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${d.getUTCFullYear()}-${mm}-${dd}`;
}

/** Epoch ms of 00:00 Algiers on the day containing `ts`. */
export function algiersDayStart(ts: number): number {
  return Math.floor((ts + ALGIERS_OFFSET) / DAY) * DAY - ALGIERS_OFFSET;
}

function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(":");
  return Number(h) * 60 + Number(m);
}

interface Interval {
  start: number;
  end: number;
}

function buildIntervals(schedule: readonly OpeningRange[], closures: readonly ClosureDay[], ts: number): Interval[] {
  const closed = new Set(closures.map((c) => c.date));
  const base = algiersDayStart(ts);
  const out: Interval[] = [];
  // Start one day back so a range running past midnight still covers `ts`.
  for (let i = -1; i <= LOOKAHEAD_DAYS; i++) {
    const dayStart = base + i * DAY;
    if (closed.has(algiersDateKey(dayStart))) continue;
    const weekday = new Date(dayStart + ALGIERS_OFFSET).getUTCDay();
    for (const r of schedule) {
      if (r.weekday !== weekday) continue;
      const start = dayStart + minutesOf(r.opens) * MIN;
      let end = dayStart + minutesOf(r.closes) * MIN;
      if (end <= start) end += DAY;
      out.push({ start, end });
    }
  }
  // Merge overlapping / touching intervals.
  out.sort((a, b) => a.start - b.start);
  const merged: Interval[] = [];
  for (const iv of out) {
    const last = merged[merged.length - 1];
    if (last && iv.start <= last.end) last.end = Math.max(last.end, iv.end);
    else merged.push({ ...iv });
  }
  return merged;
}

/** The Algerian weekend: Friday and Saturday. */
export const WEEKEND_DAYS: readonly number[] = [5, 6];

/**
 * The ranges that take orders: the whole schedule, or without the weekend when weekend ordering is
 * switched off. A Thursday range running past midnight still belongs to Thursday.
 */
export function bookableHours<T extends OpeningRange>(schedule: readonly T[], weekendOrdering: boolean): T[] {
  return weekendOrdering ? [...schedule] : schedule.filter((r) => !WEEKEND_DAYS.includes(r.weekday));
}

export function getOpeningState(
  schedule: readonly OpeningRange[],
  closures: readonly ClosureDay[],
  paused: boolean,
  ts: number,
): OpeningState {
  const intervals = buildIntervals(schedule, closures, ts);
  const current = intervals.find((iv) => iv.start <= ts && ts < iv.end);
  const next = intervals.find((iv) => iv.start > ts);
  return {
    open: !paused && current !== undefined,
    paused,
    closesAt: current ? current.end : null,
    nextOpeningAt: next ? next.start : null,
  };
}

/** True when the restaurant accepts orders at `ts` (inside hours, not closed that day, not paused). */
export function isOpenAt(
  schedule: readonly OpeningRange[],
  closures: readonly ClosureDay[],
  paused: boolean,
  ts: number,
): boolean {
  return getOpeningState(schedule, closures, paused, ts).open;
}

/**
 * Next time the restaurant opens strictly after `ts` (ignores the pause switch, which has no known
 * end), or null when nothing opens within 14 days.
 */
export function nextOpening(schedule: readonly OpeningRange[], closures: readonly ClosureDay[], ts: number): number | null {
  return getOpeningState(schedule, closures, false, ts).nextOpeningAt;
}
