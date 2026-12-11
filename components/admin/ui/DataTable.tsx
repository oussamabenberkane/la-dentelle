"use client";

import { useT } from "@/lib/i18n/client";
import { useMemo, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { IconBtn } from "./Btn";

export interface Column<T> {
  key: string;
  header: string;
  /** Cell content. */
  cell: (row: T) => ReactNode;
  /** Makes the column sortable; return a string or a number. */
  sortValue?: (row: T) => string | number;
  align?: "right";
  /** Tailwind width class for the column (`w-28`). */
  width?: string;
  /** Hide the column below this breakpoint (it still shows in the phone card unless `cardHidden`). */
  hideBelow?: "md" | "lg" | "xl";
  /** Phone card: use this cell as the card title (one column). */
  primary?: boolean;
  /** Phone card: label of the line (defaults to `header`); `false` hides the label. */
  cardLabel?: string | false;
  cardHidden?: boolean;
}

const HIDE = { md: "max-md:hidden", lg: "max-lg:hidden", xl: "max-xl:hidden" } as const;

type SortState = { key: string; dir: "asc" | "desc" } | null;

/** Accent- and case-insensitive comparison without `Intl` (identical result on server and client). */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const collate = (a: string, b: string) => {
  const x = fold(a);
  const y = fold(b);
  return x < y ? -1 : x > y ? 1 : 0;
};

/**
 * Dense table: sortable columns (aria-sort), sticky header, row actions, client pagination and a
 * responsive collapse to labelled cards below `md`. It is a client component: render it from a client
 * `*View` (cell renderers are functions and cannot cross the server boundary).
 */
export function DataTable<T>({
  rows,
  columns,
  getRowId,
  caption,
  initialSort,
  actions,
  pageSize = 25,
  empty,
  rowClassName,
  footer,
}: {
  rows: readonly T[];
  columns: readonly Column<T>[];
  getRowId: (row: T) => string;
  /** Accessible caption (visually hidden): what the table lists. */
  caption: string;
  initialSort?: { key: string; dir?: "asc" | "desc" };
  /** Last column: row actions (buttons/menu). */
  actions?: (row: T) => ReactNode;
  pageSize?: number;
  /** Shown instead of the table when there are no rows. */
  empty: ReactNode;
  rowClassName?: (row: T) => string | undefined;
  footer?: ReactNode;
}) {
  const tr = useT();
  const [sort, setSort] = useState<SortState>(initialSort ? { key: initialSort.key, dir: initialSort.dir ?? "asc" } : null);
  const [page, setPage] = useState(1);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return rows;
    const get = col.sortValue;
    const copy = [...rows];
    copy.sort((a, b) => {
      const x = get(a);
      const y = get(b);
      const cmp = typeof x === "number" && typeof y === "number" ? x - y : collate(String(x), String(y));
      return sort.dir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [rows, columns, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pages);
  const visible = sorted.slice((current - 1) * pageSize, current * pageSize);

  if (rows.length === 0) return <>{empty}</>;

  const toggle = (key: string) =>
    setSort((s) => (s?.key === key ? (s.dir === "asc" ? { key, dir: "desc" } : null) : { key, dir: "asc" }));

  const primary = columns.find((c) => c.primary) ?? columns[0];

  return (
    <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest">
      {/* Tablet and desktop: real table */}
      <div className="max-md:hidden">
        <table className="w-full border-separate border-spacing-0 text-start text-body-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((c, i) => {
                const active = sort?.key === c.key;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={c.sortValue ? (active ? (sort!.dir === "asc" ? "ascending" : "descending") : "none") : undefined}
                    className={cn(
                      "sticky top-(--adm-sticky-top,0px) z-10 h-10 border-b border-outline-variant/60 bg-surface-container-low px-3 text-label-md font-bold text-on-surface-variant",
                      i === 0 && "rounded-tl-xl",
                      !actions && i === columns.length - 1 && "rounded-tr-xl",
                      c.align === "right" && "text-end",
                      c.width,
                      c.hideBelow && HIDE[c.hideBelow],
                    )}
                  >
                    {c.sortValue ? (
                      <button
                        type="button"
                        onClick={() => toggle(c.key)}
                        className={cn("-mx-1.5 inline-flex min-h-(--adm-ctl-h-sm) items-center gap-1 rounded-md px-1.5 hover:bg-surface-container-high", c.align === "right" && "flex-row-reverse")}
                      >
                        {tr(c.header)}
                        <Icon name={active ? (sort!.dir === "asc" ? "arrow_upward" : "arrow_downward") : "unfold_more"} size={16} className={active ? "text-primary" : "text-outline"} />
                      </button>
                    ) : (
                      tr(c.header)
                    )}
                  </th>
                );
              })}
              {actions && (
                <th scope="col" className="sticky top-(--adm-sticky-top,0px) z-10 h-10 rounded-tr-xl border-b border-outline-variant/60 bg-surface-container-low px-3">
                  <span className="sr-only">{tr("Actions")}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={getRowId(row)} className={cn("group h-(--adm-row-h) hover:bg-surface-container-low/70", rowClassName?.(row))}>
                {columns.map((c) => (
                  <td key={c.key} className={cn("border-b border-outline-variant/40 px-3 py-1.5 align-middle", c.align === "right" && "text-end tabular", c.hideBelow && HIDE[c.hideBelow])}>
                    {c.cell(row)}
                  </td>
                ))}
                {actions && <td className="border-b border-outline-variant/40 px-2 py-1 text-end align-middle whitespace-nowrap">{actions(row)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phone: one labelled card per row */}
      <ul className="divide-y divide-outline-variant/40 md:hidden" aria-label={tr(caption)}>
        {visible.map((row) => (
          <li key={getRowId(row)} className={cn("space-y-1.5 px-3 py-3", rowClassName?.(row))}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 text-body-md font-bold text-on-surface">{primary.cell(row)}</div>
              {actions && <div className="shrink-0">{actions(row)}</div>}
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-body-sm">
              {columns
                .filter((c) => c !== primary && !c.cardHidden)
                .map((c) => (
                  <div key={c.key} className="contents">
                    {c.cardLabel !== false ? <dt className="text-on-surface-variant">{tr(c.cardLabel || c.header)}</dt> : <dt className="sr-only">{tr(c.header)}</dt>}
                    <dd className={cn("min-w-0 text-end", c.cardLabel === false && "col-span-2 text-start")}>{c.cell(row)}</dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
      </ul>

      {(pages > 1 || footer) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/50 px-3 py-2 text-body-sm text-on-surface-variant">
          <span className="tabular">{footer ?? `${sorted.length} éléments`}</span>
          {pages > 1 && <PaginationControls page={current} pages={pages} onPage={setPage} />}
        </div>
      )}
    </div>
  );
}

/** Previous / next with the current position. Controlled by the caller (client pagination). */
export function PaginationControls({ page, pages, onPage }: { page: number; pages: number; onPage: (page: number) => void }) {
  const tr = useT();
  return (
    <nav aria-label={tr("Pagination")} className="flex items-center gap-1">
      <IconBtn icon="chevron_left" label={tr("Page précédente")} disabled={page <= 1} onClick={() => onPage(page - 1)} />
      <span className="tabular px-1" aria-live="polite">
        {tr("Page")}{" "}{page}{" "}{tr("sur")}{" "}{pages}
      </span>
      <IconBtn icon="chevron_right" label={tr("Page suivante")} disabled={page >= pages} onClick={() => onPage(page + 1)} />
    </nav>
  );
}
