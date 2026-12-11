import type { OpeningRange } from "@/lib/contracts/opening-hours";

const DAYS = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

/** Opening hours as short lines: "Dim – Jeu · 11:30 – 23:00". Days with identical ranges are grouped; closed days are omitted. */
export function summarizeHours(hours: readonly OpeningRange[], t: (day: string) => string = (d) => d): { days: string; times: string }[] {
  const perDay = DAYS.map((_, d) =>
    hours
      .filter((h) => h.weekday === d)
      .sort((a, b) => (a.opens < b.opens ? -1 : a.opens > b.opens ? 1 : 0))
      .map((h) => `${h.opens} – ${h.closes}`)
      .join(" / "),
  );
  const groups: { from: number; to: number; times: string }[] = [];
  perDay.forEach((times, d) => {
    if (!times) return;
    const last = groups[groups.length - 1];
    if (last && last.times === times && last.to === d - 1) last.to = d;
    else groups.push({ from: d, to: d, times });
  });
  return groups.map((g) => ({ days: g.from === g.to ? t(DAYS[g.from]) : `${t(DAYS[g.from])} – ${t(DAYS[g.to])}`, times: g.times }));
}
