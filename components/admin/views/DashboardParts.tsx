"use client";

import { useFormat, useT } from "@/lib/i18n/client";
import type { DashboardKpisDTO } from "@/lib/contracts/reports";
import { ORDER_STATUSES } from "@/lib/contracts/order-status";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/cn";
import { StatusBadge } from "@/components/admin/ui/StatusBadge";

/** `YYYY-MM-DD` → epoch ms at noon UTC (a safe instant inside that Algiers day). */
const dayTs = (date: string) => Date.parse(`${date}T12:00:00Z`);

/** Round upper bound for the axis whose half is also a whole number: 7 → 8, 23 → 40, 140 → 200. */
function niceMax(value: number): number {
  if (value <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 6 ? 6 : n <= 8 ? 8 : 10;
  return Math.max(4, step * pow);
}

/**
 * Orders per day: one series, so no legend (the panel title names it). Columns ≤ 24 px, 4 px rounded caps,
 * square on the baseline, a 2 px surface gap between neighbours, three hairline ticks. The peak is labelled
 * on its cap; every column carries its value in the tooltip (hover) and in the table view below.
 */
export function DailyOrdersChart({ series }: { series: DashboardKpisDTO["series"] }) {
  const tr = useT();
  const fmt = useFormat();
  const peak = Math.max(0, ...series.map((p) => p.orders));
  const top = niceMax(peak);
  const ticks = [top, top / 2, 0];
  const peakIndex = series.findIndex((p) => p.orders === peak && peak > 0);
  const labelEvery = series.length > 14 ? 5 : 1;
  const total = series.reduce((s, p) => s + p.orders, 0);

  return (
    <figure>
      <div
        role="img"
        aria-label={tr("Commandes par jour, du {v0} au {v1} : {total} commandes, maximum {peak} en une journée.", { v0: fmt.day(dayTs(series[0].date)), v1: fmt.day(dayTs(series[series.length - 1].date)), total: total, peak: peak })}
        className="flex gap-2"
      >
        <div aria-hidden className="relative h-44 w-8 shrink-0 text-end text-body-sm text-on-surface-variant tabular">
          {ticks.map((t, i) => (
            <span key={i} className="absolute end-0 -translate-y-1/2 leading-none" style={{ top: `${(i / 2) * 100}%` }}>
              {formatNumber(t)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-44">
            {ticks.map((_, i) => (
              <span key={i} aria-hidden className={cn("absolute inset-x-0 h-px", i === 2 ? "bg-outline-variant" : "bg-outline-variant/40")} style={{ top: `${(i / 2) * 100}%` }} />
            ))}
            <div className="absolute inset-0 flex items-end gap-0.5">
              {series.map((p, i) => {
                const h = top ? (p.orders / top) * 100 : 0;
                const edge = i < series.length / 2 ? "start-0" : "end-0";
                return (
                  <div key={p.date} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
                    {/* hit area spans the whole column height */}
                    <div className="absolute inset-0" />
                    <div className="w-full max-w-6 rounded-t-[4px] bg-primary-container group-hover:bg-primary" style={{ height: `${h}%`, minHeight: p.orders > 0 ? 2 : 0 }} />
                    {i === peakIndex && (
                      <span aria-hidden className="tabular absolute -translate-y-full pb-0.5 text-body-sm font-bold text-on-surface" style={{ bottom: `${h}%` }}>
                        {p.orders}
                      </span>
                    )}
                    <div
                      aria-hidden
                      className={cn(
                        "pointer-events-none absolute bottom-full z-10 mb-1 hidden w-max max-w-48 rounded-lg bg-inverse-surface px-2.5 py-1.5 text-body-sm text-inverse-on-surface shadow-float group-hover:block",
                        edge,
                      )}
                      style={{ bottom: `calc(${h}% + 1.25rem)` }}
                    >
                      <span className="block font-bold">{fmt.day(dayTs(p.date))}</span>
                      <span className="tabular block">
                        {p.orders} {p.orders > 1 ? tr("commandes") : tr("commande")}
                      </span>
                      <span className="tabular block">{fmt.price(p.revenue)}{" "}{tr("livrés")}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div aria-hidden className="mt-1 flex gap-0.5 text-body-sm text-on-surface-variant">
            {series.map((p, i) => (
              <span key={p.date} className="tabular min-w-0 flex-1 text-center">
                {i % labelEvery === 0 || i === series.length - 1 ? Number(p.date.slice(8)) : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
      <details className="mt-3 text-body-sm">
        <summary className="inline-flex min-h-(--adm-ctl-h-sm) cursor-pointer items-center font-bold text-primary">{tr("Voir les valeurs en tableau")}</summary>
        <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-outline-variant/50">
          <table className="w-full text-start">
            <caption className="sr-only">{tr("Commandes et chiffre d'affaires par jour")}</caption>
            <thead className="sticky top-0 bg-surface-container-low">
              <tr>
                <th scope="col" className="px-3 py-1.5">{tr("Jour")}</th>
                <th scope="col" className="px-3 py-1.5 text-end">{tr("Commandes")}</th>
                <th scope="col" className="px-3 py-1.5 text-end">{tr("Livrées (DA)")}</th>
              </tr>
            </thead>
            <tbody>
              {series.map((p) => (
                <tr key={p.date} className="border-t border-outline-variant/40">
                  <th scope="row" className="px-3 py-1.5 font-normal">{fmt.day(dayTs(p.date))}</th>
                  <td className="tabular px-3 py-1.5 text-end">{p.orders}</td>
                  <td className="tabular px-3 py-1.5 text-end">{fmt.price(p.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** Proportion bar (thin, fully rounded, one hue) used inside table rows. */
export function ShareBar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.max(2, (value / max) * 100) : 0;
  return (
    <div role="img" aria-label={label} className="h-2 w-full overflow-hidden rounded-full bg-surface-container-high">
      <div className="h-full rounded-full bg-primary-container" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Orders by status: the badge carries colour + icon + label, the bar only the proportion. */
export function StatusBreakdown({ byStatus, total }: { byStatus: DashboardKpisDTO["byStatus"]; total: number }) {
  const tr = useT();
  return (
    <ul className="space-y-2">
      {ORDER_STATUSES.map((status) => {
        const n = byStatus[status] ?? 0;
        return (
          <li key={status} className="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-3">
            <StatusBadge status={status} className="w-fit" />
            <ShareBar value={n} max={total} label={tr("{n} sur {total}", { n: n, total: total })} />
            <span className="tabular text-end text-body-sm font-bold text-on-surface">{n}</span>
          </li>
        );
      })}
    </ul>
  );
}
