"use client";

import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useFormat, useT } from "@/lib/i18n/client";
import type { DashboardKpisDTO } from "@/lib/contracts/reports";
import { ORDER_STATUSES, ORDER_STATUS_SHORT, type OrderStatus } from "@/lib/contracts/order-status";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/cn";
import { StatusBadge } from "@/components/admin/ui/StatusBadge";
import { Icon } from "@/components/ui/Icon";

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
        <div aria-hidden className="relative h-36 w-8 shrink-0 text-end text-body-sm text-on-surface-variant tabular">
          {ticks.map((t, i) => (
            <span key={i} className="absolute end-0 -translate-y-1/2 leading-none" style={{ top: `${(i / 2) * 100}%` }}>
              {formatNumber(t)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-36">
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
                    <div className="flex h-full w-full max-w-6 items-end overflow-hidden">
                      <div className="dash-rise w-full rounded-t-[5px] bg-(--adm-leaf) transition-colors group-hover:bg-(--adm-moss)" style={{ height: `${h}%`, minHeight: p.orders > 0 ? 2 : 0, "--i": i } as CSSProperties} />
                    </div>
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
      <details className="group/values mt-4 text-body-sm">
        <summary className="-ms-1 inline-flex min-h-(--adm-ctl-h-sm) cursor-pointer items-center gap-1 rounded-full ps-2 pe-3 font-semibold text-on-surface-variant transition-colors select-none hover:bg-surface-container-high hover:text-on-surface">
          <Icon name="expand_more" size={18} className="transition-transform group-open/values:rotate-180" />
          {tr("Voir les valeurs en tableau")}
        </summary>
        <div className="mt-2 max-h-64 overflow-y-auto overflow-x-hidden rounded-xl border border-outline-variant">
          <table className="w-full text-start">
            <caption className="sr-only">{tr("Commandes et chiffre d'affaires par jour")}</caption>
            <thead className="sticky top-0 bg-surface-container-low">
              <tr>
                <th scope="col" className="px-3 py-1.5 text-start">{tr("Jour")}</th>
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

/** Proportion bar (thin, fully rounded, one hue). The fill is a full pill slid into place: transform only. */
export function ShareBar({ value, max, label, delay = 250 }: { value: number; max: number; label: string; delay?: number }) {
  const pct = max > 0 && value > 0 ? Math.max(3, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div role="img" aria-label={label} className="h-2 w-full overflow-hidden rounded-full bg-surface-container-high">
      <div className="dash-bar h-full w-full rounded-full bg-(--adm-leaf)" style={{ "--off": `${100 - pct}%`, "--d": delay } as CSSProperties} />
    </div>
  );
}

/** A figure that counts up on load and when the period changes. Server render keeps the final value. */
export function CountUp({ value, kind = "number" }: { value: number; kind?: "number" | "price" | "minutes" }) {
  const tr = useT();
  const fmt = useFormat();
  const text = useCallback(
    (n: number) => (kind === "price" ? fmt.price(n) : kind === "minutes" ? `${formatNumber(n)} ${tr("min")}` : formatNumber(n)),
    [kind, fmt, tr],
  );
  const [initial] = useState(() => text(value));
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const start = shown.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || start === value) {
      shown.current = value;
      el.textContent = text(value);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 750);
      const n = Math.round(start + (value - start) * (1 - Math.pow(1 - p, 3)));
      shown.current = n;
      el.textContent = text(n);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    el.textContent = text(start);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, text]);

  return (
    <span ref={ref} suppressHydrationWarning>
      {initial}
    </span>
  );
}

/** Bar and legend dot colours for the stacked status bar; the chip beside each dot carries icon + label. */
const SEGMENT: Record<OrderStatus, string> = {
  en_attente: "bg-secondary-fixed-dim",
  confirmee: "bg-primary-fixed-dim",
  preparation: "bg-tertiary-fixed-dim",
  prete: "bg-primary-container",
  en_route: "bg-primary",
  livree: "bg-outline",
  refusee: "bg-error",
  annulee: "bg-error-container",
};

/** Orders by status: one stacked proportion bar, then every status with its count (zeros muted). */
export function StatusBreakdown({ byStatus, total }: { byStatus: DashboardKpisDTO["byStatus"]; total: number }) {
  const tr = useT();
  const rows = ORDER_STATUSES.map((status) => ({ status, n: byStatus[status] ?? 0 }));
  return (
    <div>
      <div
        role="img"
        aria-label={rows.filter((r) => r.n > 0).map((r) => `${tr(ORDER_STATUS_SHORT[r.status])} ${r.n}`).join(", ") || tr("Aucune commande")}
        className="h-3 overflow-hidden rounded-full bg-surface-container-high"
      >
        <div className="dash-sweep flex h-full gap-0.5">
          {rows.filter((r) => r.n > 0).map((r) => (
            <span key={r.status} className={cn("h-full rounded-full", SEGMENT[r.status])} style={{ flex: `${r.n} 1 0`, minWidth: 6 }} />
          ))}
        </div>
      </div>
      <p className="mt-2 text-body-sm text-on-surface-variant">
        <span className="tabular font-bold text-on-surface">{formatNumber(total)}</span> {tr(total > 1 ? "commandes" : "commande")}
      </p>
      <ul className="mt-2 grid grid-cols-1 gap-x-4 gap-y-0.5 @xs:grid-cols-2">
        {rows.map(({ status, n }) => (
          <li key={status} className="flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-surface-container-low">
            <span aria-hidden className={cn("size-2 shrink-0 rounded-full", SEGMENT[status])} />
            <StatusBadge status={status} className="w-fit" />
            <span className={cn("tabular ms-auto text-body-sm", n > 0 ? "font-bold text-on-surface" : "text-on-surface-variant")}>{n}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface RankedRow {
  key: string;
  name: string;
  count: number;
  amount: number;
}

const COLLAPSED = 5;

/** Ranked list (dishes, areas): top 5 with a proportion bar; "Voir tout" opens the rest in a scrollable list. */
export function RankedTable({ caption, nameLabel, countLabel, amountLabel, rows, empty }: { caption: string; nameLabel: string; countLabel: string; amountLabel: string; rows: RankedRow[]; empty: string }) {
  const tr = useT();
  const fmt = useFormat();
  const [open, setOpen] = useState(false);
  if (rows.length === 0) return <p className="px-4 pb-5 text-body-sm text-on-surface-variant sm:px-5">{empty}</p>;
  const max = rows[0].count;
  const sum = rows.reduce((s, r) => s + r.count, 0);
  const shown = open ? rows : rows.slice(0, COLLAPSED);
  return (
    <div>
      <div className={cn(open && "max-h-72 overflow-y-auto overflow-x-hidden")}>
        <table className="w-full text-body-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className={cn("text-label-md text-on-surface-variant", open && "sticky top-0 bg-surface-container-lowest")}>
            <tr>
              <th scope="col" className="px-4 pb-2 text-start font-semibold sm:ps-5">{nameLabel}</th>
              <th scope="col" className="w-1/4 px-2 pb-2 max-sm:hidden"><span className="sr-only">{tr("Part")}</span></th>
              <th scope="col" className="px-2 pb-2 text-end font-semibold">{countLabel}</th>
              <th scope="col" className="px-4 pb-2 text-end font-semibold sm:pe-5">{amountLabel}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={r.key} className="border-t border-outline-variant transition-colors hover:bg-surface-container-low">
                <th scope="row" className="px-4 py-2.5 text-start font-semibold text-on-surface sm:ps-5">{r.name}</th>
                <td className="px-2 py-2.5 max-sm:hidden"><ShareBar value={r.count} max={max} delay={350 + i * 60} label={tr("{n} sur {total}", { n: r.count, total: sum })} /></td>
                <td className="tabular px-2 py-2.5 text-end">{formatNumber(r.count)}</td>
                <td className="tabular whitespace-nowrap px-4 py-2.5 text-end sm:pe-5">{fmt.price(r.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > COLLAPSED && (
        <div className="border-t border-outline-variant px-3 py-1.5">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex min-h-(--adm-ctl-h-sm) items-center gap-1 rounded-full ps-2 pe-3 text-label-md font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
          >
            <Icon name={open ? "expand_less" : "expand_more"} size={18} />
            {open ? tr("Réduire") : `${tr("Voir tout")} (${rows.length})`}
          </button>
        </div>
      )}
    </div>
  );
}
